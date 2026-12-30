import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { YoutubeTranscript } from 'youtube-transcript';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SUPPORTED_TEXT_MODELS = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.5-flash-lite',
]);
const RAW_ENV_MODEL = (process.env.GEMINI_MODEL || '').trim();
const GEMINI_MODEL = SUPPORTED_TEXT_MODELS.has(RAW_ENV_MODEL)
  ? RAW_ENV_MODEL
  : 'gemini-helium';
const EMBED_MODEL = 'gemini-embedding-2';

const NO_SDK_RETRY = { maxRetries: 0 };

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        retryOptions: { attempts: 1 },
      },
    })
  : null;

// Dedicated v1beta client for gemini-3.5-transcribe (SDK >= 3.0.0 defaults to v1)
const audioAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        retryOptions: { attempts: 1 },
      },
    })
  : null;

// Bounded server-side caches to avoid duplicate Gemini & YouTube calls
const SUMMARY_CACHE_MAX = 200;
const AI_CACHE_TTL_MS = 20 * 60 * 1000;
const TRANSCRIPT_CACHE_TTL_MS = 30 * 60 * 1000;
const summaryCache = new Map<string, { content: string; createdAt: number }>();
const aiResponseCache = new Map<string, { data: unknown; expiresAt: number }>();
const transcriptCache = new Map<string, { data: unknown; expiresAt: number }>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function setSummaryCache(key: string, content: string) {
  if (summaryCache.size >= SUMMARY_CACHE_MAX) {
    const oldestKey = summaryCache.keys().next().value;
    if (oldestKey) summaryCache.delete(oldestKey);
  }
  summaryCache.set(key, { content, createdAt: Date.now() });
}

function getTimedCache<T>(map: Map<string, { data: unknown; expiresAt: number }>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.data as T;
}

function setTimedCache(map: Map<string, { data: unknown; expiresAt: number }>, key: string, data: unknown, ttlMs: number, maxSize = 200) {
  if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
  map.set(key, { data, expiresAt: Date.now() + ttlMs });
}

async function runDeduplicated<T>(key: string, factory: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key);
  if (existing) return existing as Promise<T>;
  const promise = factory().finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

function classifyGeminiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('timeout')) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'AI service took too long to respond. Showing grounded local summary — please retry in a moment.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'QUOTA_EXHAUSTED',
      message: 'Gemini API quota is currently exhausted. Please try again later or use the local grounded fallback summary.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 503,
      code: 'AUTH_ERROR',
      message: 'AI service key is missing or needs attention in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 502,
      code: 'MODEL_NOT_FOUND',
      message: `Configured AI model (${GEMINI_MODEL}) could not be found.`,
    };
  }
  return {
    status: 503,
    code: 'UNAVAILABLE',
    message: 'AI service is temporarily unavailable. Please try again in a moment.',
  };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs = 22000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), timeoutMs);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxRetries = 1, timeoutMs = 22000): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (err) {
      const info = classifyGeminiError(err);
      // Do NOT retry quota exhaustion, auth errors, missing model, or slow timeouts
      if (
        info.code === 'QUOTA_EXHAUSTED' ||
        info.code === 'AUTH_ERROR' ||
        info.code === 'MODEL_NOT_FOUND' ||
        info.code === 'TIMEOUT'
      ) {
        throw err;
      }
      attempt += 1;
      if (attempt > maxRetries) throw err;
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt - 1)));
    }
  }
}

function getAIClient(res: Response): GoogleGenAI | null {
  if (!ai) {
    res.status(503).json({
      code: 'NO_API_KEY',
      message: 'Gemini AI is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable live AI generation.',
    });
    return null;
  }
  return ai;
}

const SUMMARY_MODE_PROMPTS: Record<string, string> = {
  quick: 'Provide a crisp Quick Summary in 5-7 high-impact bullet points capturing only the core ideas from the source.',
  short: 'Provide a clear Short Summary (around 150-220 words) organized into 2 concise paragraphs.',
  detailed: 'Provide a thorough Detailed Summary with structured headings and clear explanations of every major section found in the document.',
  chapter: 'Provide a Chapter-wise / Section-wise Summary preserving the document order and referencing page numbers where present.',
  topic: 'Provide a Topic-wise Summary grouping concepts logically by theme with concise explanations and page references.',
  exam: 'Provide Exam Preparation Notes focusing on high-yield concepts, likely exam questions, memory hooks, and structured takeaways.',
  points: 'Extract a numbered list of Important Points directly supported by the document text (include page references).',
  definitions: 'Extract Key Definitions from the document as clean "Term: Definition (p. X)" entries. Only include terms actually defined or explained in the text.',
  pros_cons: 'Extract Advantages and Disadvantages (or strengths and limitations) explicitly discussed in the document. If none are discussed, state that clearly without inventing content.',
  formulas: 'Extract Important Formulas, equations, laws, or core rules present in the document with brief explanations of variables. If none exist in the text, state that clearly.',
  conclusion: 'Provide a clear Conclusion synthesizing the document’s primary findings, implications, and takeaways.',
  revision: 'Create rapid Revision Notes designed for last-minute review: bold key terms, concise takeaways, and 3 self-check questions based only on the text.',
};

const LANGUAGE_INSTRUCTIONS: Record<string, string> = {
  english: 'Write in clear, polished academic English.',
  tamil: 'Write the summary clearly in Tamil (தமிழ்), keeping universal technical terms, formulas, and English acronyms in parentheses where helpful for students.',
  simple_english: 'Write in Simple English using short sentences, plain everyday words, and brief analogies that a beginner student can immediately grasp.',
};

const chunkSchema = z.object({
  pageStart: z.number().int().min(1).max(5000),
  pageEnd: z.number().int().min(1).max(5000),
  text: z.string().min(1).max(16000),
});

const summarizeReqSchema = z.object({
  docHash: z.string().min(4).max(128),
  fileName: z.string().min(1).max(200),
  mode: z.enum([
    'quick', 'short', 'detailed', 'chapter', 'topic', 'exam',
    'points', 'definitions', 'pros_cons', 'formulas', 'conclusion', 'revision',
  ]),
  language: z.enum(['english', 'tamil', 'simple_english']),
  chunks: z.array(chunkSchema).min(1).max(40),
  forceRegenerate: z.boolean().optional(),
});

const chatReqSchema = z.object({
  fileName: z.string().min(1).max(200),
  question: z.string().min(1).max(2000),
  style: z.enum(['simple', 'detailed', 'exam']).default('detailed'),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
    .max(12)
    .optional(),
  relevantChunks: z.array(chunkSchema).min(1).max(8),
});

const ocrReqSchema = z.object({
  pageNumber: z.number().int().min(1).max(5000),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']).default('image/png'),
  imageBase64: z.string().min(100).max(12_000_000),
});

const embedReqSchema = z.object({
  texts: z.array(z.string().min(1).max(8000)).min(1).max(24),
});

const quizReqSchema = z.object({
  subjectName: z.string().min(1).max(100),
  topic: z.string().min(1).max(120),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced', 'expert']),
  count: z.number().int().min(1).max(15),
  questionTypes: z
    .array(z.enum(['mcq', 'true_false', 'fill_blank', 'match', 'short_answer', 'numerical']))
    .min(1)
    .max(6),
  excludePrompts: z.array(z.string().max(300)).max(60).optional(),
  documentExcerpt: z.string().max(12000).optional(),
});

const flashcardsReqSchema = z.object({
  title: z.string().min(1).max(140),
  sourceText: z.string().min(20).max(20000),
  count: z.number().int().min(3).max(20).default(8),
});

const youtubeTranscriptReqSchema = z.object({
  url: z.string().min(5).max(400),
  preferredLang: z.enum(['auto', 'en', 'ta']).default('auto'),
});

const youtubeContentReqSchema = z.object({
  title: z.string().min(1).max(200),
  mode: z.enum([
    'complete_summary',
    'short_notes',
    'detailed_notes',
    'topic_explanation',
    'key_points',
    'definitions',
    'important_concepts',
    'qa',
    'revision_notes',
    'timestamp_outline',
  ]),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  segments: z
    .array(
      z.object({
        startSec: z.number().min(0).max(86400),
        durationSec: z.number().min(0).max(3600).default(5),
        text: z.string().min(1).max(1000),
      })
    )
    .min(1)
    .max(600),
});

const tutorReqSchema = z.object({
  question: z.string().min(1).max(2500),
  mode: z
    .enum(['simple', 'detailed', 'exam', 'beginner', 'step_by_step', 'revision'])
    .default('detailed'),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  hintsFirst: z.boolean().default(false),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
    .max(16)
    .optional(),
  documentName: z.string().max(200).optional(),
  documentChunks: z.array(chunkSchema).max(8).optional(),
});

const parseAnswerKeyReqSchema = z.object({
  rawText: z.string().min(10).max(35000),
  assignmentTitle: z.string().min(1).max(200),
});

const evaluateReqSchema = z.object({
  assignmentTitle: z.string().min(1).max(200),
  questionPrompt: z.string().min(1).max(3000),
  expectedAnswer: z.string().min(1).max(6000),
  markingCriteria: z.string().max(3000).optional(),
  partialMarkRules: z.string().max(2000).optional(),
  studentAnswer: z.string().max(12000),
  maxMarks: z.number().min(0.5).max(100),
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '28mb' }));

// Security headers suitable for iframe preview and PWA
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(ai),
    model: GEMINI_MODEL,
  });
});

app.post('/api/ai/ocr', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = ocrReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid OCR request payload.' });
    return;
  }
  const { pageNumber, mimeType, imageBase64 } = parsed.data;
  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are a high-precision OCR extractor for educational documents. Transcribe all readable text, headings, formulas, and table content accurately. Output plain text only without commentary.',
        input: [
          { type: 'image', mime_type: mimeType, data: imageBase64 },
          { type: 'text', text: `Extract all text verbatim from page ${pageNumber}.` },
        ],
        store: false,
      }, NO_SDK_RETRY)
    );
    res.json({ pageNumber, text: (interaction.output_text ?? '').trim() });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

app.post('/api/ai/embed', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = embedReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid embedding request.' });
    return;
  }
  try {
    const result = await withTransientRetry(() =>
      client.models.embedContent({
        model: EMBED_MODEL,
        contents: parsed.data.texts,
      })
    );
    const vectors = (result.embeddings ?? []).map((e) => e.values ?? []);
    res.json({ embeddings: vectors });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

app.post('/api/ai/summarize', async (req: Request, res: Response) => {
  const parsed = summarizeReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid summarize request payload.' });
    return;
  }
  const { docHash, fileName, mode, language, chunks, forceRegenerate } = parsed.data;
  const cacheKey = `${docHash}:${mode}:${language}`;

  if (!forceRegenerate && summaryCache.has(cacheKey)) {
    const cached = summaryCache.get(cacheKey)!;
    res.json({ content: cached.content, cached: true, source: 'ai' });
    return;
  }

  const client = getAIClient(res);
  if (!client) return;

  // Cap total context cleanly to preserve speed & quota
  const assembled = chunks
    .map((c) => `[Page ${c.pageStart}${c.pageEnd > c.pageStart ? `-${c.pageEnd}` : ''}]\n${c.text}`)
    .join('\n\n')
    .slice(0, 48000);

  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: [
          'You are AI StudyMate, a strict, accurate academic document summarizer.',
          'CRITICAL RULE: Base EVERY statement exclusively on the provided document excerpts.',
          'Do NOT invent facts, numbers, definitions, formulas, or examples that are not present in the source.',
          'If a requested section (like formulas or disadvantages) is not in the document, say so transparently.',
          'Cite page numbers naturally like (p. 2) when referencing specific facts.',
          LANGUAGE_INSTRUCTIONS[language],
        ].join('\n'),
        input: `Document Title: ${fileName}\n\nTask: ${SUMMARY_MODE_PROMPTS[mode]}\n\nDocument Excerpts:\n${assembled}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      }, NO_SDK_RETRY)
    );
    const content = (interaction.output_text ?? '').trim();
    if (!content) {
      res.status(502).json({ code: 'EMPTY_OUTPUT', message: 'AI returned an empty summary. Please try again.' });
      return;
    }
    setSummaryCache(cacheKey, content);
    res.json({ content, cached: false, source: 'ai' });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = chatReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid chat request payload.' });
    return;
  }
  const { fileName, question, style, history = [], relevantChunks } = parsed.data;

  const styleGuide =
    style === 'simple'
      ? 'Explain in simple, beginner-friendly language with clear short sentences.'
      : style === 'exam'
      ? 'Structure as an exam-oriented answer: concise definition, key points, and conclusion ready to write in an exam.'
      : 'Provide a detailed, well-structured explanation grounded directly in the excerpts.';

  const contextBlock = relevantChunks
    .map(
      (c, i) =>
        `Source ${i + 1} (${fileName}, Page ${c.pageStart}${c.pageEnd > c.pageStart ? `-${c.pageEnd}` : ''}):\n${c.text}`
    )
    .join('\n\n---\n\n')
    .slice(0, 32000);

  const historyText = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
    .join('\n');

  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: [
          'You are AI StudyMate, a grounded document tutor.',
          'Answer ONLY using the provided Source excerpts. Never fabricate facts outside the document.',
          'If the document excerpts do not contain the answer, clearly state that the uploaded document does not cover that question.',
          'Reference exact page numbers inline like (p. 3).',
          styleGuide,
        ].join('\n'),
        input: `${historyText ? `Recent Conversation:\n${historyText}\n\n` : ''}Relevant Document Excerpts:\n${contextBlock}\n\nStudent Question: ${question}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      }, NO_SDK_RETRY)
    );
    const answer = (interaction.output_text ?? '').trim();
    const citations = relevantChunks.slice(0, 4).map((c) => ({
      fileName,
      pageStart: c.pageStart,
      pageEnd: c.pageEnd,
      excerpt: c.text.slice(0, 260).trim() + (c.text.length > 260 ? '…' : ''),
    }));
    res.json({ answer, citations });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

app.post('/api/ai/quiz', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = quizReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid quiz generation parameters.' });
    return;
  }
  const { subjectName, topic, difficulty, count, questionTypes, excludePrompts = [], documentExcerpt } = parsed.data;

  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are an expert educator writing accurate, unambiguous quiz questions with verified correct answers and clear explanations. Never repeat excluded prompts.',
        input: [
          `Generate exactly ${count} unique quiz questions.`,
          `Subject: ${subjectName}`,
          `Topic: ${topic}`,
          `Difficulty: ${difficulty}`,
          `Allowed question types: ${questionTypes.join(', ')}`,
          excludePrompts.length ? `Do NOT repeat these previously seen questions:\n- ${excludePrompts.slice(0, 30).join('\n- ')}` : '',
          documentExcerpt ? `Ground the questions strictly in this source material:\n${documentExcerpt.slice(0, 12000)}` : '',
          'For "mcq": supply 4 distinct options and exact matching correctAnswer.',
          'For "true_false": supply options ["True", "False"] and correctAnswer "True" or "False".',
          'For "fill_blank": include "____" in prompt and supply the short exact word/phrase in correctAnswer (options can be []).',
          'For "match": supply 3 pairs as "Term -> Definition" in matchPairs and set correctAnswer to "matched".',
          'For "short_answer": supply a crisp model answer in correctAnswer and 2-4 keyWords expected.',
          'For "numerical": supply a math/science calculation problem with a single numeric correctAnswer and set numericTolerance if helpful.',
        ]
          .filter(Boolean)
          .join('\n'),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['mcq', 'true_false', 'fill_blank', 'match', 'short_answer', 'numerical'] },
                prompt: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctAnswer: { type: 'string' },
                explanation: { type: 'string' },
                numericTolerance: { type: 'number' },
                matchPairs: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      left: { type: 'string' },
                      right: { type: 'string' },
                    },
                    required: ['left', 'right'],
                  },
                },
                keywords: { type: 'array', items: { type: 'string' } },
              },
              required: ['type', 'prompt', 'correctAnswer', 'explanation'],
            },
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }, NO_SDK_RETRY)
    );
    const raw = (interaction.output_text ?? '[]').trim();
    const generated = JSON.parse(raw);
    res.json({ questions: Array.isArray(generated) ? generated : [] });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

app.post('/api/ai/flashcards', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = flashcardsReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid flashcards request.' });
    return;
  }
  const { title, sourceText, count } = parsed.data;
  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: 'Create concise, high-retention study flashcards grounded strictly in the provided source text.',
        input: `Title: ${title}\nCreate ${count} question-and-answer flashcards from this material:\n${sourceText.slice(0, 18000)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                answer: { type: 'string' },
                hint: { type: 'string' },
              },
              required: ['question', 'answer'],
            },
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }, NO_SDK_RETRY)
    );
    const raw = (interaction.output_text ?? '[]').trim();
    const cards = JSON.parse(raw);
    res.json({ cards: Array.isArray(cards) ? cards : [] });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

// --- YouTube Public Caption Transcript Helper (SSRF-safe) ---
const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function parseSafeYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (YT_ID_RE.test(trimmed)) return trimmed;
  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') {
    id = parsed.pathname.split('/').filter(Boolean)[0] || null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') id = parsed.searchParams.get('v');
    else if (
      parsed.pathname.startsWith('/embed/') ||
      parsed.pathname.startsWith('/shorts/') ||
      parsed.pathname.startsWith('/live/')
    ) {
      id = parsed.pathname.split('/')[2] || null;
    }
  } else {
    return null;
  }
  return id && YT_ID_RE.test(id) ? id : null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchYouTubeOEmbed(videoId: string, signal: AbortSignal): Promise<{ title?: string; author?: string; thumbnailUrl?: string }> {
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const r = await fetch(oembedUrl, { signal });
    if (!r.ok) return {};
    const json = (await r.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
    return {
      title: typeof json.title === 'string' ? json.title.trim() : undefined,
      author: typeof json.author_name === 'string' ? json.author_name.trim() : undefined,
      thumbnailUrl: typeof json.thumbnail_url === 'string' ? json.thumbnail_url : undefined,
    };
  } catch {
    return {};
  }
}

function detectServerSpokenLanguage(text: string, hintCode?: string): {
  detectedLanguage: 'tamil' | 'english' | 'other';
  languageOption: 'tamil' | 'english';
  languageCode: string;
  languageLabel: string;
} {
  const sample = text.slice(0, 8000);
  const tamilCount = (sample.match(/[\u0B80-\u0BFF]/g) || []).length;
  const latinCount = (sample.match(/[A-Za-z]/g) || []).length;
  const code = (hintCode || '').toLowerCase().split('-')[0];

  if (tamilCount >= 12 || (tamilCount >= 4 && tamilCount >= latinCount * 0.25) || code === 'ta') {
    return {
      detectedLanguage: 'tamil',
      languageOption: 'tamil',
      languageCode: 'ta',
      languageLabel: 'Tamil (தமிழ்)',
    };
  }

  const scriptMap: Array<{ re: RegExp; code: string; label: string }> = [
    { re: /[\u0900-\u097F]/g, code: 'hi', label: 'Hindi' },
    { re: /[\u0C00-\u0C7F]/g, code: 'te', label: 'Telugu' },
    { re: /[\u0D00-\u0D7F]/g, code: 'ml', label: 'Malayalam' },
    { re: /[\u0C80-\u0CFF]/g, code: 'kn', label: 'Kannada' },
    { re: /[\u0600-\u06FF]/g, code: 'ar', label: 'Arabic' },
  ];
  for (const s of scriptMap) {
    if ((sample.match(s.re) || []).length >= 15) {
      return {
        detectedLanguage: 'other',
        languageOption: 'english',
        languageCode: s.code,
        languageLabel: s.label,
      };
    }
  }

  if (code && code !== 'en' && code !== 'auto') {
    return {
      detectedLanguage: 'other',
      languageOption: 'english',
      languageCode: code,
      languageLabel: code.toUpperCase(),
    };
  }

  return {
    detectedLanguage: 'english',
    languageOption: 'english',
    languageCode: 'en',
    languageLabel: 'English',
  };
}

function parseTimestampedTextToSegments(rawText: string): Array<{ startSec: number; durationSec: number; text: string; speaker?: string }> {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const segs: Array<{ startSec: number; durationSec: number; text: string; speaker?: string }> = [];
  const tsRe = /^\[?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]?\s*[-–—]?\s*(.+)$/;
  let running = 0;

  for (const line of lines) {
    const m = line.match(tsRe);
    if (m) {
      const h = m[1] ? Number(m[1]) : 0;
      const min = Number(m[2]);
      const sec = Number(m[3]);
      const startSec = h * 3600 + min * 60 + sec;
      const content = m[4].trim();
      const spkMatch = content.match(/^([A-Z][A-Za-z0-9 .]{1,26}):\s+(.+)$/);
      if (content) {
        segs.push({
          startSec,
          durationSec: 12,
          ...(spkMatch ? { speaker: spkMatch[1].trim(), text: spkMatch[2].trim() } : { text: content }),
        });
        running = startSec + 12;
      }
    } else {
      const spkMatch = line.match(/^([A-Z][A-Za-z0-9 .]{1,26}):\s+(.+)$/);
      segs.push({
        startSec: running,
        durationSec: 12,
        ...(spkMatch ? { speaker: spkMatch[1].trim(), text: spkMatch[2].trim() } : { text: line }),
      });
      running += 12;
    }
  }
  return segs;
}

function extractJsonArrayAfterKey(source: string, keyLiteral: string): unknown[] | null {
  const keyIdx = source.indexOf(keyLiteral);
  if (keyIdx === -1) return null;
  const startBracket = source.indexOf('[', keyIdx + keyLiteral.length);
  if (startBracket === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startBracket; i < source.length && i < startBracket + 250000; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(source.slice(startBracket, i + 1));
          return Array.isArray(parsed) ? parsed : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function isAllowedGoogleVideoUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'googlevideo.com' || host.endsWith('.googlevideo.com')) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

interface DirectAudioCandidate {
  url: string;
  mimeType: string;
  contentLength: number;
}

/**
 * Inspects public player adaptiveFormats ONLY for direct, unencrypted HTTPS audio URLs
 * without bypassing signatureCipher, n-param obfuscation, or DRM.
 */
function extractDirectPublicAudioStream(html: string): DirectAudioCandidate | null {
  const formats = extractJsonArrayAfterKey(html, '"adaptiveFormats":') as
    | Array<{ url?: string; mimeType?: string; contentLength?: string; signatureCipher?: string }>
    | null;
  if (!formats || formats.length === 0) return null;

  const MAX_AUDIO_BYTES = 16 * 1024 * 1024;
  const candidates: DirectAudioCandidate[] = [];

  for (const fmt of formats) {
    if (!fmt || typeof fmt.url !== 'string' || fmt.signatureCipher) continue;
    const rawMime = typeof fmt.mimeType === 'string' ? fmt.mimeType.split(';')[0].trim().toLowerCase() : '';
    if (rawMime !== 'audio/mp4' && rawMime !== 'audio/webm') continue;
    const safeUrl = isAllowedGoogleVideoUrl(fmt.url);
    if (!safeUrl) continue;
    const len = fmt.contentLength ? Number(fmt.contentLength) || 0 : 0;
    if (len > MAX_AUDIO_BYTES) continue;
    candidates.push({ url: safeUrl.toString(), mimeType: rawMime, contentLength: len });
  }

  if (candidates.length === 0) return null;
  // Prefer smallest valid audio stream (preferring audio/mp4 or webm under 16MB) for speed
  candidates.sort((a, b) => (a.contentLength || 99_999_999) - (b.contentLength || 99_999_999));
  return candidates[0];
}

async function fetchBoundedAudioBuffer(url: string, signal: AbortSignal, maxBytes = 16 * 1024 * 1024): Promise<Buffer | null> {
  const res = await fetch(url, {
    signal,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AIStudyMate/1.0)' },
  }).catch(() => null);
  if (!res || !res.ok || !res.body) return null;

  const declared = Number(res.headers.get('content-length') || 0);
  if (declared > maxBytes) return null;

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return null;
        }
        chunks.push(value);
      }
    }
  } catch {
    return null;
  }
  if (total < 1024) return null;
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

async function transcribeAudioBufferWithGemini(
  audioBase64: string,
  mimeType: string
): Promise<Array<{ startSec: number; durationSec: number; text: string; speaker?: string }> | null> {
  if (!audioAi) return null;
  const interaction = await withTimeout(
    audioAi.interactions.create(
      {
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: [
              'Transcribe ALL spoken content in this audio verbatim in the EXACT original spoken language.',
              'CRITICAL RULES:',
              '- If spoken in Tamil, write strictly in Tamil Unicode script (தமிழ்). Do NOT translate into English.',
              '- If spoken in English, write strictly in English.',
              '- If spoken in another language, write strictly in that original spoken language.',
              '- Never summarize, paraphrase, translate, or fabricate missing parts.',
              '- Preserve exact sentence order and prefix natural speaker turns or sections with [MM:SS] timestamps on separate lines.',
            ].join('\n'),
          },
        ],
        store: false,
      },
      NO_SDK_RETRY
    ),
    60000
  );
  const rawTranscript = (interaction.output_text ?? '').trim();
  if (!rawTranscript) return null;
  const segs = parseTimestampedTextToSegments(rawTranscript);
  return segs.length > 0 ? segs : null;
}

app.post('/api/youtube/transcript', async (req: Request, res: Response) => {
  console.log('[YouTube Transcript] Request received for URL:', req.body?.url);
  const parsed = youtubeTranscriptReqSchema.safeParse(req.body);
  if (!parsed.success) {
    console.log('[YouTube Transcript] Invalid input payload');
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Please enter a valid YouTube video URL.' });
    return;
  }
  const videoId = parseSafeYouTubeId(parsed.data.url);
  console.log('[YouTube Transcript] Parsed Video ID:', videoId);
  if (!videoId) {
    res.status(400).json({
      code: 'INVALID_YOUTUBE_URL',
      message: 'That does not look like a valid YouTube link. Supported formats: youtube.com/watch?v=..., youtu.be/..., and youtube.com/shorts/...',
    });
    return;
  }

  const transcriptCacheKey = `${videoId}:${parsed.data.preferredLang}`;
  const cachedTranscript = getTimedCache<Record<string, unknown>>(transcriptCache, transcriptCacheKey);
  if (cachedTranscript) {
    console.log('[YouTube Transcript] Returning cached transcript for:', videoId);
    res.json({ ...cachedTranscript, cached: true });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  const fallbackThumb = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;

  try {
    console.log('[YouTube Transcript] Step 1: Fetching oembed meta and calling YoutubeTranscript (InnerTube API)...');
    const [oembedMeta, transcriptItems] = await Promise.all([
      fetchYouTubeOEmbed(videoId, controller.signal),
      YoutubeTranscript.fetchTranscript(videoId, {
        lang: parsed.data.preferredLang !== 'auto' ? parsed.data.preferredLang : undefined,
      }).catch((err) => {
        console.log('[YouTube Transcript] YoutubeTranscript error / not available:', err instanceof Error ? err.message : err);
        return null;
      }),
    ]);

    const title = oembedMeta.title || `YouTube Video (${videoId})`;
    const author = oembedMeta.author || 'YouTube Creator';
    const thumbnailUrl = oembedMeta.thumbnailUrl || fallbackThumb;

    console.log('[YouTube Transcript] oembed title:', title, '| transcriptItems count:', transcriptItems?.length ?? 0);

    if (transcriptItems && transcriptItems.length > 0) {
      console.log('[YouTube Transcript] Successfully extracted captions via InnerTube/YoutubeTranscript.');
      const segs = transcriptItems.map((item) => {
        const rawOffset = Number(item.offset) || 0;
        const rawDuration = Number(item.duration) || 4000;
        const startSec = rawOffset > 1000 ? rawOffset / 1000 : rawOffset;
        const durationSec = rawDuration > 1000 ? rawDuration / 1000 : (rawDuration || 4);
        const cleaned = decodeHtmlEntities(item.text);
        const speakerMatch = cleaned.match(/^(?:>>\s*)?([A-Z][A-Za-z0-9 .]{1,26}):\s+(.+)$/);
        return {
          startSec,
          durationSec: durationSec > 0 ? durationSec : 4,
          ...(speakerMatch ? { speaker: speakerMatch[1].trim(), text: speakerMatch[2].trim() } : { text: cleaned }),
        };
      });

      const fullText = segs.map((s: { speaker?: string; text: string }) => (s.speaker ? `${s.speaker}: ${s.text}` : s.text)).join(' ').slice(0, 120000);
      const langInfo = detectServerSpokenLanguage(fullText, parsed.data.preferredLang !== 'auto' ? parsed.data.preferredLang : undefined);

      const payload = {
        videoId,
        title,
        author,
        durationSec: segs.length > 0 ? Math.ceil(segs[segs.length - 1].startSec + (segs[segs.length - 1].durationSec || 4)) : 0,
        thumbnailUrl,
        segments: segs.slice(0, 600),
        fullText,
        source: 'youtube_captions',
        ...langInfo,
      };

      setTimedCache(transcriptCache, transcriptCacheKey, payload, TRANSCRIPT_CACHE_TTL_MS, 100);
      res.json(payload);
      return;
    }

    console.log('[YouTube Transcript] Step 2: Captions unavailable via YoutubeTranscript. Attempting watch page HTML and audio fallback...');
    const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    const htmlRes = await fetch(watchUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AIStudyMate/1.0)' },
    }).catch((err) => {
      console.log('[YouTube Transcript] Watch page fetch error:', err instanceof Error ? err.message : err);
      return null;
    });

    if (htmlRes && htmlRes.ok) {
      const html = await htmlRes.text();
      console.log('[YouTube Transcript] Watch page fetched. HTML length:', html.length);
      const audioCandidate = extractDirectPublicAudioStream(html);
      console.log('[YouTube Transcript] Audio candidate found:', audioCandidate ? audioCandidate.url : 'none');
      if (audioCandidate && audioAi) {
        const audioBuffer = await fetchBoundedAudioBuffer(audioCandidate.url, controller.signal);
        console.log('[YouTube Transcript] Audio buffer fetched, size in bytes:', audioBuffer ? audioBuffer.length : 'null/failed');
        if (audioBuffer) {
          const sttSegments = await transcribeAudioBufferWithGemini(
            audioBuffer.toString('base64'),
            audioCandidate.mimeType
          ).catch((err) => {
            console.log('[YouTube Transcript] Gemini STT error:', err instanceof Error ? err.message : err);
            return null;
          });
          console.log('[YouTube Transcript] STT segments count:', sttSegments?.length ?? 0);
          if (sttSegments && sttSegments.length > 0) {
            const fullText = sttSegments
              .map((s) => (s.speaker ? `${s.speaker}: ${s.text}` : s.text))
              .join(' ')
              .slice(0, 120000);
            const langInfo = detectServerSpokenLanguage(fullText);
            const payload = {
              videoId,
              title,
              author,
              durationSec: 0,
              thumbnailUrl,
              segments: sttSegments.slice(0, 600),
              fullText,
              source: 'audio_transcription',
              ...langInfo,
            };
            setTimedCache(transcriptCache, transcriptCacheKey, payload, TRANSCRIPT_CACHE_TTL_MS, 100);
            res.json(payload);
            return;
          }
        }
      }
    } else {
      console.log('[YouTube Transcript] Watch page fetch failed or returned non-ok status:', htmlRes?.status);
    }

    console.log('[YouTube Transcript] Step 3: All automated extraction methods failed. Video transcripts disabled or restricted.');
    res.status(422).json({
      code: 'TRANSCRIPTION_UNAVAILABLE',
      videoId,
      title,
      author,
      thumbnailUrl,
      message: 'Extraction failed: 1) YouTube captions are unavailable/disabled on this video. 2) Automatic audio access was unsuccessful due to YouTube signature encryption and server access restrictions. 3) No transcript was generated to prevent AI hallucinations. Consequently, transcript-dependent learning materials (Mind Map, Flowchart, and Q&A) cannot be built for this video.',
    });
  } catch (err) {
    console.log('[YouTube Transcript] Unexpected exception in transcript route:', err);
    res.status(422).json({
      code: 'TRANSCRIPTION_UNAVAILABLE',
      videoId,
      thumbnailUrl: fallbackThumb,
      message: `This video could not be transcribed: ${err instanceof Error ? err.message : 'Unknown error'}`,
    });
  } finally {
    clearTimeout(timer);
  }
});

const YT_MODE_INSTRUCTIONS: Record<string, string> = {
  complete_summary: 'Write a thorough, well-structured summary covering every major section of the lecture transcript.',
  short_notes: 'Write crisp, high-yield short revision notes (6-10 bullet points).',
  detailed_notes: 'Write detailed structured study notes with clear headings, sub-bullets, and timestamp references.',
  topic_explanation: 'Explain each major topic taught in the video step-by-step for a student learning it for the first time.',
  key_points: 'List the most important points and takeaways numbered clearly with timestamps.',
  definitions: 'Extract all key terms and definitions actually mentioned in the transcript.',
  important_concepts: 'Identify core concepts, principles, or formulas discussed and explain how they connect.',
  qa: 'Generate 6 important question-and-answer pairs grounded strictly in the transcript.',
  revision_notes: 'Create fast exam-eve revision notes with bold key terms and 3 self-check questions.',
  timestamp_outline: 'Build a clean timestamped chapter outline referencing the actual timestamps from the transcript.',
};

app.post('/api/ai/youtube-content', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = youtubeContentReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid YouTube content request.' });
    return;
  }
  const { title, mode, language, segments } = parsed.data;
  const formatted = segments
    .slice(0, 300)
    .map((s) => {
      const m = Math.floor(s.startSec / 60);
      const sec = Math.floor(s.startSec % 60);
      return `[${m}:${String(sec).padStart(2, '0')}] ${s.text}`;
    })
    .join('\n')
    .slice(0, 42000);

  const cacheKey = `yt:${mode}:${language}:${title.slice(0, 48)}:${formatted.slice(0, 240)}:${formatted.length}`;
  const cached = getTimedCache<{ content: string }>(aiResponseCache, cacheKey);
  if (cached) {
    res.json({ content: cached.content, source: 'ai', cached: true });
    return;
  }

  try {
    const content = await runDeduplicated(cacheKey, async () => {
      const interaction = await withTransientRetry(() =>
        client.interactions.create({
          model: GEMINI_MODEL,
          system_instruction: [
            'You are AI StudyMate, turning video lecture transcripts into accurate study materials.',
            'CRITICAL RULE: Ground EVERY claim strictly in the provided transcript segments. Do NOT invent content outside the transcript.',
            'Cite timestamps like [2:15] when referencing key ideas.',
            LANGUAGE_INSTRUCTIONS[language],
          ].join('\n'),
          input: `Video Title: ${title}\nTask: ${YT_MODE_INSTRUCTIONS[mode]}\n\nTranscript:\n${formatted}`,
          generation_config: { thinking_level: 'minimal' },
          store: false,
        }, NO_SDK_RETRY)
      );
      return (interaction.output_text ?? '').trim();
    });
    if (!content) {
      res.status(502).json({ code: 'EMPTY_OUTPUT', message: 'AI returned empty notes. Please retry.' });
      return;
    }
    setTimedCache(aiResponseCache, cacheKey, { content }, AI_CACHE_TTL_MS);
    res.json({ content, source: 'ai' });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

// --- Fast SSE Streaming Endpoint for Progressive AI Rendering ---
const streamReqSchema = z.object({
  kind: z.enum(['youtube_content', 'paragraph_action', 'pdf_summary', 'tutor_reply']),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  title: z.string().max(200).optional(),
  mode: z.string().max(60).optional(),
  action: z.enum(['explain', 'questions', 'notes', 'tamil', 'simplify']).optional(),
  text: z.string().min(1).max(44000),
  question: z.string().max(2500).optional(),
  hintsFirst: z.boolean().optional(),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(3000) }))
    .max(10)
    .optional(),
});

app.post('/api/ai/stream', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = streamReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid streaming request payload.' });
    return;
  }

  const { kind, language, title = 'Study Material', mode = 'complete_summary', action = 'explain', text, question = '', hintsFirst = false, history = [] } = parsed.data;
  const langRule = action === 'tamil' ? LANGUAGE_INSTRUCTIONS.tamil : LANGUAGE_INSTRUCTIONS[language];

  let systemInstruction = 'You are AI StudyMate, a clear and accurate academic study engine.';
  let inputPrompt = text;

  if (kind === 'youtube_content') {
    const taskPrompt = YT_MODE_INSTRUCTIONS[mode] || YT_MODE_INSTRUCTIONS.complete_summary;
    systemInstruction = [
      'You are AI StudyMate, turning video lecture transcripts into crisp, accurate study materials.',
      'Ground EVERY claim strictly in the provided transcript. Do NOT invent outside facts.',
      'Cite timestamps like [2:15] when referencing key ideas.',
      langRule,
    ].join('\n');
    inputPrompt = `Video Title: ${title}\nTask: ${taskPrompt}\n\nTranscript:\n${text.slice(0, 38000)}`;
  } else if (kind === 'paragraph_action') {
    const actionGuide: Record<string, string> = {
      explain: 'Explain this exact transcript paragraph clearly for a student using simple logic and examples based strictly on its meaning.',
      questions: 'Generate 3 concise exam questions (1-mark, 2-mark, conceptual) strictly based on this paragraph.',
      notes: 'Convert this paragraph into clean, concise bullet-point study notes preserving key terms.',
      tamil: 'Translate and briefly explain this paragraph clearly in Tamil (தமிழ்), keeping universal technical terms in parentheses.',
      simplify: 'Rewrite this paragraph in very simple, beginner-friendly English without losing accuracy.',
    };
    systemInstruction = [
      'You are AI StudyMate providing an instant focused explanation for a single transcript excerpt.',
      'Stay strictly faithful to the excerpt. Be crisp and fast to read.',
      langRule,
    ].join('\n');
    inputPrompt = `Video: ${title}\nAction: ${actionGuide[action]}\n\nParagraph:\n${text.slice(0, 6000)}`;
  } else if (kind === 'pdf_summary') {
    const modePrompt = SUMMARY_MODE_PROMPTS[mode] || SUMMARY_MODE_PROMPTS.quick;
    systemInstruction = [
      'You are AI StudyMate summarizing student study documents accurately.',
      'Ground every claim strictly in the provided excerpts and cite page numbers like (p. 2).',
      langRule,
    ].join('\n');
    inputPrompt = `Document: ${title}\nTask: ${modePrompt}\n\nExcerpts:\n${text.slice(0, 38000)}`;
  } else {
    const modeGuide = TUTOR_MODE_GUIDES[mode] || TUTOR_MODE_GUIDES.detailed;
    const histText = history.slice(-6).map((h) => `${h.role === 'user' ? 'Student' : 'Tutor'}: ${h.content}`).join('\n');
    systemInstruction = [
      'You are AI StudyMate Tutor, a supportive and accurate academic tutor.',
      modeGuide,
      hintsFirst ? 'Give 2-3 helpful hints and a probing question FIRST before revealing the full final answer.' : 'Give a clear, well-structured explanation.',
      langRule,
    ].join('\n');
    inputPrompt = [histText ? `History:\n${histText}` : '', text.trim() ? `Context:\n${text.slice(0, 20000)}` : '', `Student Question: ${question || text.slice(0, 1000)}`]
      .filter(Boolean)
      .join('\n\n');
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const cacheKey = `stream:${kind}:${mode}:${action}:${language}:${title.slice(0, 40)}:${question.slice(0, 80)}:${text.length}:${text.slice(0, 120)}`;
  if (kind !== 'tutor_reply') {
    const cached = getTimedCache<{ content: string }>(aiResponseCache, cacheKey);
    if (cached && !clientClosed) {
      res.write(`data: ${JSON.stringify({ delta: cached.content, cached: true })}\n\n`);
      res.write(`data: ${JSON.stringify({ done: true, cached: true })}\n\n`);
      res.end();
      return;
    }
  }

  let fullOutput = '';
  try {
    const stream = await withTimeout(
      client.interactions.create(
        {
          model: GEMINI_MODEL,
          system_instruction: systemInstruction,
          input: inputPrompt,
          generation_config: { thinking_level: 'minimal' },
          stream: true,
          store: false,
        },
        NO_SDK_RETRY
      ),
      25000
    );

    for await (const event of stream as AsyncIterable<{ event_type?: string; delta?: { type?: string; text?: string } }>) {
      if (clientClosed) break;
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        fullOutput += event.delta.text;
        res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
      }
    }

    if (!clientClosed) {
      if (fullOutput.trim() && kind !== 'tutor_reply') {
        setTimedCache(aiResponseCache, cacheKey, { content: fullOutput.trim() }, AI_CACHE_TTL_MS);
      }
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
  } catch (err) {
    if (!clientClosed) {
      const info = classifyGeminiError(err);
      res.write(`data: ${JSON.stringify({ error: info.message, code: info.code })}\n\n`);
      res.end();
    }
  }
});

// --- Separate YouTube Questions Generator ---
function resolveYouTubeLanguageRule(language: 'english' | 'tamil' | 'simple_english', languageLabel?: string): string {
  if (language === 'tamil') {
    return 'Write EVERYTHING strictly in simple, clear Tamil (தமிழ்) matching a Tamil-medium student. Keep universal symbols/acronyms in parentheses only if helpful.';
  }
  if (languageLabel && languageLabel !== 'English' && languageLabel !== 'Tamil (தமிழ்)') {
    return `Write EVERYTHING strictly in ${languageLabel} (the original language of the transcript) using clear, easy student-friendly wording.`;
  }
  return 'Write EVERYTHING strictly in clear, simple English that students can read effortlessly.';
}

const youtubeQuestionsReqSchema = z.object({
  title: z.string().min(1).max(200),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  languageLabel: z.string().max(60).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard', 'exam']).default('easy'),
  count: z.number().int().min(3).max(20).default(8),
  questionTypes: z
    .array(z.enum(['1m', '2m', '5m', '10m', 'mcq', 'short_answer', 'long_answer', 'conceptual', 'application']))
    .min(1)
    .max(9)
    .default(['short_answer', 'conceptual', 'application']),
  segments: z
    .array(
      z.object({
        startSec: z.number().min(0).max(86400),
        durationSec: z.number().min(0).max(3600).default(5),
        text: z.string().min(1).max(1000),
      })
    )
    .min(1)
    .max(400),
});

app.post('/api/ai/youtube-questions', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = youtubeQuestionsReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid YouTube questions request.' });
    return;
  }
  const { title, language, languageLabel, difficulty, count, questionTypes, segments } = parsed.data;
  const formatted = segments
    .slice(0, 260)
    .map((s) => `[${Math.floor(s.startSec / 60)}:${String(Math.floor(s.startSec % 60)).padStart(2, '0')}] ${s.text}`)
    .join('\n')
    .slice(0, 34000);

  const cacheKey = `ytq:${title.slice(0, 40)}:${language}:${languageLabel || ''}:${difficulty}:${count}:${questionTypes.sort().join(',')}:${formatted.length}`;
  const cached = getTimedCache<{ questions: unknown[] }>(aiResponseCache, cacheKey);
  if (cached) {
    res.json({ questions: cached.questions, cached: true });
    return;
  }

  try {
    const out = await runDeduplicated(cacheKey, async () => {
      const interaction = await withTransientRetry(() =>
        client.interactions.create({
          model: GEMINI_MODEL,
          system_instruction: [
            'You are AI StudyMate generating easy, student-friendly QUESTIONS ONLY (no answers) strictly from the provided video transcript.',
            'Include a balanced mix of: basic understanding questions, short-answer questions, important concept questions, and application-based questions (only when supported by the video).',
            'Every question MUST be grounded strictly in facts spoken in the transcript.',
            'Include topic label, marks (1, 2, or 5), and approximate timestampSec from the transcript.',
            resolveYouTubeLanguageRule(language, languageLabel),
          ].join('\n'),
          input: `Video: ${title}\nDifficulty: ${difficulty}\nCount: ${count}\nRequested Types: ${questionTypes.join(', ')}\n\nTranscript:\n${formatted}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                questions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      number: { type: 'number' },
                      type: { type: 'string' },
                      marks: { type: 'number' },
                      difficulty: { type: 'string' },
                      prompt: { type: 'string' },
                      options: { type: 'array', items: { type: 'string' } },
                      timestampSec: { type: 'number' },
                      topic: { type: 'string' },
                    },
                    required: ['number', 'type', 'marks', 'prompt'],
                  },
                },
              },
              required: ['questions'],
            },
          },
          generation_config: { thinking_level: 'low' },
          store: false,
        }, NO_SDK_RETRY)
      );
      return JSON.parse((interaction.output_text ?? '{}').trim());
    });
    const questions = Array.isArray(out.questions)
      ? out.questions.slice(0, count).map((q: Record<string, unknown>, idx: number) => ({
          number: idx + 1,
          type: typeof q.type === 'string' ? q.type : questionTypes[0],
          marks: Math.max(1, Number(q.marks) || 2),
          difficulty: typeof q.difficulty === 'string' ? q.difficulty : difficulty,
          prompt: String(q.prompt || ''),
          options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : undefined,
          timestampSec: typeof q.timestampSec === 'number' ? Math.max(0, Math.round(q.timestampSec)) : undefined,
          topic: typeof q.topic === 'string' ? q.topic : undefined,
        }))
      : [];
    setTimedCache(aiResponseCache, cacheKey, { questions }, AI_CACHE_TTL_MS);
    res.json({ questions });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

// --- Separate Google-Verified & Mark-Based YouTube Answers Generator ---
const MARK_GUIDES: Record<1 | 2 | 5 | 13 | 16, string> = {
  1: '1 MARK EXAM ANSWER: Give 1 crisp, direct sentence or exact definition (approx. 15-30 words). Be completely accurate with zero fluff.',
  2: '2 MARKS EXAM ANSWER: Give a concise 1-sentence definition followed by 2 clear bullet points covering the core facts (approx. 40-65 words).',
  5: '5 MARKS EXAM ANSWER: Structure clearly with: 1) Definition / Introduction, 2) 4-5 numbered key points with clear student explanations, 3) A short example from the topic, 4) Brief Conclusion (approx. 130-190 words).',
  13: '13 MARKS EXAM ANSWER: Write a comprehensive, exam-ready structured answer with: Introduction, clear Headings & Subheadings, detailed step-by-step explanations of technical terms, real-world/video Examples, a clean ASCII text diagram/flowchart in DIAGRAM_OR_COMPARISON, Advantages/Limitations or Applications, and Conclusion.',
  16: '16 MARKS EXAM ANSWER: Write a complete long-form university exam essay covering all major dimensions of the topic: thorough Introduction, structured multi-part Headings & Subheadings, step-by-step working/examples, plain-language explanation of every technical term, a detailed ASCII diagram + comparison table in DIAGRAM_OR_COMPARISON, Applications/Pros/Cons, and a strong Conclusion.',
};

const youtubeAnswersReqSchema = z.object({
  title: z.string().min(1).max(200),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  languageLabel: z.string().max(60).optional(),
  marks: z.union([z.literal(1), z.literal(2), z.literal(5), z.literal(13), z.literal(16)]).default(2),
  questions: z
    .array(
      z.object({
        number: z.number().int().min(1).max(50),
        type: z.string().max(32),
        marks: z.number().min(1).max(20),
        prompt: z.string().min(1).max(1000),
      })
    )
    .min(1)
    .max(20),
  segments: z
    .array(
      z.object({
        startSec: z.number().min(0).max(86400),
        durationSec: z.number().min(0).max(3600).default(5),
        text: z.string().min(1).max(1000),
      })
    )
    .min(1)
    .max(400),
});

function extractGoogleSearchReferences(interaction: unknown): Array<{ title: string; url: string }> {
  const byUrl = new Map<string, string>();
  const addRef = (rawUrl?: unknown, rawTitle?: unknown) => {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
      const cleanUrl = parsed.toString();
      const title =
        typeof rawTitle === 'string' && rawTitle.trim()
          ? rawTitle.trim().slice(0, 140)
          : parsed.hostname.replace(/^www\./, '');
      if (!byUrl.has(cleanUrl)) {
        byUrl.set(cleanUrl, title);
      }
    } catch {
      // ignore invalid URL
    }
  };

  const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps ?? [];
  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann?.type === 'url_citation') {
              addRef(ann.url, ann.title);
            }
          }
        }
      }
    } else if (step?.type === 'google_search_result' && Array.isArray(step.result)) {
      for (const item of step.result as Array<Record<string, unknown>>) {
        addRef(item?.url, item?.title);
      }
    }
  }

  return Array.from(byUrl.entries()).map(([url, title]) => ({ title, url }));
}

function parseTaggedAnswerBlocks(
  rawText: string,
  questions: Array<{ number: number }>,
  marks: 1 | 2 | 5 | 13 | 16
): Array<{
  number: number;
  marks: 1 | 2 | 5 | 13 | 16;
  answer: string;
  explanation: string;
  videoBasis?: string;
  verifiedAdditions?: string;
  corrections?: string;
  diagramOrComparison?: string;
  timestampSec?: number;
  keywords: string[];
}> {
  const results: Array<{
    number: number;
    marks: 1 | 2 | 5 | 13 | 16;
    answer: string;
    explanation: string;
    videoBasis?: string;
    verifiedAdditions?: string;
    corrections?: string;
    diagramOrComparison?: string;
    timestampSec?: number;
    keywords: string[];
  }> = [];

  const itemRegex = /===ANSWER_ITEM\s+(\d+)===([\s\S]*?)===END_ITEM===/g;
  const fieldTags = [
    'NUMBER',
    'ANSWER',
    'EXPLANATION',
    'VIDEO_BASIS',
    'VERIFIED_ADDITIONS',
    'CORRECTIONS',
    'DIAGRAM_OR_COMPARISON',
    'KEYWORDS',
    'TIMESTAMP_SEC',
  ];

  const extractField = (body: string, tag: string): string => {
    const idx = body.search(new RegExp(`^${tag}:`, 'm'));
    if (idx === -1) return '';
    const afterLabel = body.slice(idx + tag.length + 1);
    const nextFieldRe = new RegExp(`\\n(?:${fieldTags.join('|')}):`, 'm');
    const nextMatch = afterLabel.match(nextFieldRe);
    const slice = nextMatch && typeof nextMatch.index === 'number'
      ? afterLabel.slice(0, nextMatch.index)
      : afterLabel;
    return slice.trim();
  };

  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(rawText)) !== null) {
    const blockNum = Number(match[1]) || 0;
    const body = match[2] || '';
    const explicitNum = Number(extractField(body, 'NUMBER')) || blockNum || questions[results.length]?.number || results.length + 1;
    const answer = extractField(body, 'ANSWER');
    const explanation = extractField(body, 'EXPLANATION');
    const videoBasis = extractField(body, 'VIDEO_BASIS');
    const verifiedAdditions = extractField(body, 'VERIFIED_ADDITIONS');
    const corrections = extractField(body, 'CORRECTIONS');
    const diagramOrComparison = extractField(body, 'DIAGRAM_OR_COMPARISON');
    const keywordsRaw = extractField(body, 'KEYWORDS');
    const tsRaw = extractField(body, 'TIMESTAMP_SEC');
    const tsNum = tsRaw && /^\d+$/.test(tsRaw.trim()) ? Number(tsRaw.trim()) : undefined;
    const keywords = keywordsRaw
      .split(/[,|\n]/)
      .map((k) => k.replace(/^[-•*\s]+/, '').trim())
      .filter(Boolean)
      .slice(0, 6);

    if (answer) {
      results.push({
        number: explicitNum,
        marks,
        answer,
        explanation,
        ...(videoBasis && !/^none$/i.test(videoBasis) ? { videoBasis } : {}),
        ...(verifiedAdditions && !/^none$/i.test(verifiedAdditions) ? { verifiedAdditions } : {}),
        ...(corrections && !/^none$/i.test(corrections) ? { corrections } : {}),
        ...(diagramOrComparison && !/^none$/i.test(diagramOrComparison) ? { diagramOrComparison } : {}),
        ...(typeof tsNum === 'number' ? { timestampSec: Math.max(0, Math.round(tsNum)) } : {}),
        keywords,
      });
    }
  }

  return results;
}

app.post('/api/ai/youtube-answers', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = youtubeAnswersReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid YouTube answers request.' });
    return;
  }
  const { title, language, languageLabel, marks, questions, segments } = parsed.data;
  const formatted = segments
    .slice(0, 260)
    .map((s) => `[${Math.floor(s.startSec / 60)}:${String(Math.floor(s.startSec % 60)).padStart(2, '0')}] ${s.text}`)
    .join('\n')
    .slice(0, 32000);
  const qList = questions.map((q) => `Q${q.number} (${q.type}): ${q.prompt}`).join('\n');

  const systemInstruction = [
    'You are AI StudyMate generating student-friendly, exam-structured ANSWERS mapped 1:1 to every question number.',
    MARK_GUIDES[marks],
    'Use Google Search to verify technical/factual accuracy against reliable educational sources, enrich incomplete explanations, and catch any factual error or omission in the video.',
    'CRITICAL DISTINCTION: Clearly separate what the video explicitly explains (VIDEO_BASIS) from verified external knowledge/enhancements (VERIFIED_ADDITIONS) and any corrections (CORRECTIONS — write "None" if video is accurate).',
    'Explain every technical term in simple student-friendly language.',
    resolveYouTubeLanguageRule(language, languageLabel),
    'Output EACH answer strictly using this exact delimited template (no markdown code fences around the whole output):',
    '===ANSWER_ITEM <number>===',
    'NUMBER: <question number>',
    'ANSWER: <complete exam-formatted answer matching the requested mark depth>',
    'EXPLANATION: <step-by-step simple student explanation clarifying any technical terms>',
    'VIDEO_BASIS: <1-3 sentences summarizing what the video itself said>',
    'VERIFIED_ADDITIONS: <verified supporting detail/example from Google-grounded knowledge, or None>',
    'CORRECTIONS: <any factual correction to the video if needed, else None>',
    marks >= 13
      ? 'DIAGRAM_OR_COMPARISON: <clean ASCII text diagram/flowchart or comparison table>'
      : 'DIAGRAM_OR_COMPARISON: None',
    'KEYWORDS: <comma-separated 3-5 exam keywords>',
    'TIMESTAMP_SEC: <integer timestamp seconds from transcript>',
    '===END_ITEM===',
  ].join('\n');

  const inputPrompt = `Video Title: ${title}\nTarget Answer Depth: ${marks} Marks\n\nQuestions:\n${qList}\n\nTranscript:\n${formatted}`;

  try {
    let interaction: unknown = null;
    let searchSources: Array<{ title: string; url: string }> = [];

    try {
      interaction = await withTimeout(
        client.interactions.create(
          {
            model: GEMINI_MODEL,
            system_instruction: systemInstruction,
            input: inputPrompt,
            tools: [{ type: 'google_search' }],
            generation_config: { thinking_level: marks >= 13 ? 'medium' : 'low' },
            store: false,
          },
          NO_SDK_RETRY
        ),
        45000
      );
      searchSources = extractGoogleSearchReferences(interaction);
    } catch (searchErr) {
      const info = classifyGeminiError(searchErr);
      if (info.code === 'QUOTA_EXHAUSTED' || info.code === 'AUTH_ERROR') {
        throw searchErr;
      }
      // Retry without google_search tool if tool execution failed transiently; mark verificationStatus honestly as unverified
      interaction = await withTimeout(
        client.interactions.create(
          {
            model: GEMINI_MODEL,
            system_instruction: systemInstruction,
            input: inputPrompt,
            generation_config: { thinking_level: 'low' },
            store: false,
          },
          NO_SDK_RETRY
        ),
        35000
      );
      searchSources = [];
    }

    const rawOutput = String((interaction as { output_text?: string })?.output_text ?? '').trim();
    const parsedItems = parseTaggedAnswerBlocks(rawOutput, questions, marks);

    if (parsedItems.length === 0) {
      res.status(502).json({
        code: 'EMPTY_OUTPUT',
        message: 'AI returned an unexpected answer format. Please retry.',
      });
      return;
    }

    const isTamil = language === 'tamil';
    const isVerified = searchSources.length > 0;
    const unverifiedNote = isTamil
      ? 'Google தேடல் சரிபார்ப்பு இணைப்புகள் கிடைக்காததால், வீடியோ உரையின் அடிப்படையிலான விடை மட்டுமே காட்டப்படுகிறது.'
      : 'Google Search grounding did not return cited web URLs for this response, so verification status is unverified and no external references are claimed.';

    const answers = parsedItems.map((item) => ({
      ...item,
      verificationStatus: isVerified ? ('verified' as const) : ('unverified' as const),
      verificationNote: isVerified
        ? isTamil
          ? 'Google தேடல் ஆதாரங்களுடன் சரிபார்க்கப்பட்டது'
          : 'Verified with Google Search sources'
        : unverifiedNote,
      references: isVerified ? searchSources : [],
    }));

    res.json({ answers });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

// --- Focused Single Paragraph Action (non-stream fast JSON fallback) ---
const paragraphActionReqSchema = z.object({
  title: z.string().max(200).default('Video Transcript'),
  action: z.enum(['explain', 'questions', 'notes', 'tamil', 'simplify']),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  text: z.string().min(4).max(6000),
});

app.post('/api/ai/paragraph-action', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = paragraphActionReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid paragraph action payload.' });
    return;
  }
  const { title, action, language, text } = parsed.data;
  const guides: Record<string, string> = {
    explain: 'Explain this paragraph clearly in plain language.',
    questions: 'Generate 3 exam questions (1-mark, 2-mark, conceptual) strictly from this paragraph.',
    notes: 'Convert this paragraph into concise study notes with bold terms.',
    tamil: 'Translate and briefly explain this paragraph clearly in Tamil (தமிழ்).',
    simplify: 'Rewrite this paragraph in very simple English keeping full accuracy.',
  };
  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: `${guides[action]} ${action === 'tamil' ? LANGUAGE_INSTRUCTIONS.tamil : LANGUAGE_INSTRUCTIONS[language]}`,
        input: `Source: ${title}\n\nExcerpt:\n${text}`,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      }, NO_SDK_RETRY)
    );
    res.json({ content: (interaction.output_text ?? '').trim() });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

// --- Interactive Mind Map Generator ---
const mindMapReqSchema = z.object({
  title: z.string().min(1).max(200),
  sourceText: z.string().min(20).max(36000),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  languageLabel: z.string().max(60).optional(),
  branchFocus: z.string().max(120).optional(),
});

app.post('/api/ai/mindmap', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = mindMapReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid mind map request.' });
    return;
  }
  const { title, sourceText, language, languageLabel, branchFocus } = parsed.data;
  const cacheKey = `mm:${title.slice(0, 40)}:${language}:${languageLabel || ''}:${branchFocus || 'all'}:${sourceText.length}`;
  if (!branchFocus) {
    const cached = getTimedCache<unknown>(aiResponseCache, cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
  }
  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: [
          'You are AI StudyMate building an easy-to-understand hierarchical mind map STRICTLY from the provided transcript.',
          'Never invent topics, definitions, or examples not mentioned in the transcript.',
          branchFocus
            ? `Regenerate rich deeper sub-nodes focused specifically on the branch "${branchFocus}" and return 1 branch object.`
            : 'Put the main topic at the center, create 4 to 6 main concept branches, and under each branch include 2 to 4 subtopics/definitions/examples actually found in the transcript (tagged kind: concept | definition | example).',
          'Use short, easy-to-read labels (2-6 words) and 1-2 sentence explanations per node.',
          resolveYouTubeLanguageRule(language, languageLabel),
        ].join('\n'),
        input: `Topic Title: ${title}\n\nTranscript Content:\n${sourceText.slice(0, 30000)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              centralSummary: { type: 'string' },
              branches: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    explanation: { type: 'string' },
                    children: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          label: { type: 'string' },
                          explanation: { type: 'string' },
                          kind: { type: 'string', enum: ['concept', 'definition', 'example'] },
                        },
                        required: ['id', 'label', 'explanation'],
                      },
                    },
                  },
                  required: ['id', 'label', 'explanation', 'children'],
                },
              },
            },
            required: ['title', 'centralSummary', 'branches'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }, NO_SDK_RETRY)
    );
    const out = JSON.parse((interaction.output_text ?? '{}').trim());
    if (!branchFocus) setTimedCache(aiResponseCache, cacheKey, out, AI_CACHE_TTL_MS);
    res.json(out);
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

// --- Interactive Flowchart Generator ---
const flowchartReqSchema = z.object({
  title: z.string().min(1).max(200),
  sourceText: z.string().min(20).max(36000),
  flowType: z.enum(['process', 'decision', 'algorithm', 'concept', 'architecture']).default('process'),
  language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
  languageLabel: z.string().max(60).optional(),
});

app.post('/api/ai/flowchart', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = flowchartReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid flowchart request.' });
    return;
  }
  const { title, sourceText, flowType, language, languageLabel } = parsed.data;
  const cacheKey = `fc:${title.slice(0, 40)}:${flowType}:${language}:${languageLabel || ''}:${sourceText.length}`;
  const cached = getTimedCache<unknown>(aiResponseCache, cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }
  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: [
          `You are AI StudyMate analyzing whether the transcript explains a real step-by-step ${flowType}, workflow, algorithm, cause-effect chain, or decision flow.`,
          'FIRST decide honestly: if the transcript is purely descriptive, casual conversation, poetry, greeting, or lacks sequential steps/workflow, set isProcedural = false, explain why in notProceduralReason, and return empty nodes and edges arrays.',
          'ONLY when the transcript genuinely explains steps, workflow, or decisions, set isProcedural = true and produce 5 to 9 ordered nodes (start, process, decision, output, end) with short labels (2-5 words), concise detail explanations, and directed edges (Yes/No labels for decision branches).',
          resolveYouTubeLanguageRule(language, languageLabel),
        ].join('\n'),
        input: `Topic Title: ${title}\nFlowchart Type: ${flowType}\n\nTranscript Material:\n${sourceText.slice(0, 30000)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              flowType: { type: 'string', enum: ['process', 'decision', 'algorithm', 'concept', 'architecture'] },
              isProcedural: { type: 'boolean' },
              notProceduralReason: { type: 'string' },
              nodes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    detail: { type: 'string' },
                    kind: { type: 'string', enum: ['start', 'process', 'decision', 'output', 'end'] },
                  },
                  required: ['id', 'label', 'detail', 'kind'],
                },
              },
              edges: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    from: { type: 'string' },
                    to: { type: 'string' },
                    label: { type: 'string' },
                  },
                  required: ['from', 'to'],
                },
              },
            },
            required: ['title', 'flowType', 'isProcedural', 'nodes', 'edges'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }, NO_SDK_RETRY)
    );
    const out = JSON.parse((interaction.output_text ?? '{}').trim());
    setTimedCache(aiResponseCache, cacheKey, out, AI_CACHE_TTL_MS);
    res.json(out);
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

const TUTOR_MODE_GUIDES: Record<string, string> = {
  simple: 'Give a crystal-clear, simple explanation in plain language with a relatable analogy.',
  detailed: 'Give a comprehensive, well-structured academic explanation covering the core concept, reasoning, and an example.',
  exam: 'Structure as an exam-ready answer: concise definition, numbered key points, formula/example if relevant, and brief conclusion.',
  beginner: 'Assume zero prior background. Start from fundamentals and gently build up understanding.',
  step_by_step: 'Break the solution or concept down into clearly numbered logical steps showing every transition.',
  revision: 'Give a rapid high-yield summary with bold terms, a memory hook, and 2 quick self-test questions.',
};

app.post('/api/ai/tutor', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = tutorReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid AI Tutor request.' });
    return;
  }
  const { question, mode, language, hintsFirst, history = [], documentName, documentChunks = [] } = parsed.data;

  const docContext = documentChunks.length
    ? documentChunks
        .map(
          (c, i) =>
            `Source ${i + 1} (${documentName || 'Document'}, Page ${c.pageStart}${c.pageEnd > c.pageStart ? `-${c.pageEnd}` : ''}):\n${c.text}`
        )
        .join('\n\n---\n\n')
        .slice(0, 28000)
    : '';

  const histText = history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
    .join('\n');

  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: [
          'You are AI StudyMate Tutor, a supportive, accurate academic tutor for students.',
          TUTOR_MODE_GUIDES[mode],
          hintsFirst
            ? 'IMPORTANT: Guide the student with 2-3 helpful hints and a probing question FIRST instead of immediately giving away the complete final answer, unless they explicitly ask for the full solution.'
            : 'Provide a clear, complete teaching answer.',
          docContext
            ? 'When answering from the attached document, prioritize those excerpts and cite page numbers like (p. 3). Clearly say if a detail comes from general knowledge outside the document.'
            : 'Teach accurately and clearly using standard academic principles.',
          LANGUAGE_INSTRUCTIONS[language],
          'At the end, return valid JSON matching the schema with "answer" (formatted Markdown with clean math notation) and "followUps" (2-3 short suggested follow-up questions).',
        ].join('\n'),
        input: [
          histText ? `Conversation History:\n${histText}` : '',
          docContext ? `Attached Document Excerpts:\n${docContext}` : '',
          `Student Question: ${question}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: { type: 'string' },
              followUps: { type: 'array', items: { type: 'string' } },
            },
            required: ['answer', 'followUps'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }, NO_SDK_RETRY)
    );
    const parsedOut = JSON.parse((interaction.output_text ?? '{}').trim());
    const citations = documentChunks.slice(0, 3).map((c) => ({
      fileName: documentName || 'Attached PDF',
      pageStart: c.pageStart,
      pageEnd: c.pageEnd,
      excerpt: c.text.slice(0, 240).trim() + (c.text.length > 240 ? '…' : ''),
    }));
    res.json({
      answer: typeof parsedOut.answer === 'string' ? parsedOut.answer : 'Could not generate a response.',
      citations,
      followUps: Array.isArray(parsedOut.followUps) ? parsedOut.followUps.slice(0, 3) : [],
    });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

app.post('/api/ai/parse-answer-key', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = parseAnswerKeyReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid answer key text payload.' });
    return;
  }
  const { rawText, assignmentTitle } = parsed.data;
  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'Extract a structured draft answer key from teacher-provided text for manual review. Do NOT invent answers not present in the text. Assign accurate question types (mcq, true_false, fill_blank, numerical, short_answer, long_answer), maxMarks (default 2 if unspecified), expectedAnswer, markingCriteria, and explanation.',
        input: `Assignment: ${assignmentTitle}\n\nRaw Answer Key Text:\n${rawText.slice(0, 30000)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    number: { type: 'number' },
                    type: {
                      type: 'string',
                      enum: ['mcq', 'true_false', 'fill_blank', 'numerical', 'short_answer', 'long_answer'],
                    },
                    prompt: { type: 'string' },
                    maxMarks: { type: 'number' },
                    expectedAnswer: { type: 'string' },
                    markingCriteria: { type: 'string' },
                    partialMarkRules: { type: 'string' },
                    explanation: { type: 'string' },
                  },
                  required: ['number', 'type', 'prompt', 'maxMarks', 'expectedAnswer'],
                },
              },
            },
            required: ['questions'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }, NO_SDK_RETRY)
    );
    const out = JSON.parse((interaction.output_text ?? '{}').trim());
    res.json({ questions: Array.isArray(out.questions) ? out.questions : [] });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

app.post('/api/ai/evaluate', async (req: Request, res: Response) => {
  const client = getAIClient(res);
  if (!client) return;
  const parsed = evaluateReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid evaluation payload.' });
    return;
  }
  const { assignmentTitle, questionPrompt, expectedAnswer, markingCriteria, partialMarkRules, studentAnswer, maxMarks } = parsed.data;

  if (!studentAnswer.trim()) {
    res.json({
      awardedMarks: 0,
      maxMarks,
      feedback: 'No answer was submitted for this question.',
      missingPoints: ['Blank answer.'],
      confidence: 1,
      needsReview: false,
    });
    return;
  }

  try {
    const interaction = await withTransientRetry(() =>
      client.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: [
          'You are a strict, fair academic grading assistant producing PROVISIONAL marks for teacher review.',
          'CRITICAL GRADING INTEGRITY RULES:',
          '- Compare semantic meaning, reasoning, and conceptual accuracy against the teacher-supplied expected answer and rubric.',
          '- NEVER award marks merely because a student repeats keywords without coherent understanding.',
          '- Award partial marks ONLY when clearly justified by the marking criteria / partial mark rules.',
          '- Flag needsReview = true whenever the student answer is ambiguous, borderline, uses an alternative valid method, or your confidence < 0.75.',
          `- awardedMarks must be between 0 and ${maxMarks} (use 0.5 increments max).`,
        ].join('\n'),
        input: [
          `Assignment: ${assignmentTitle}`,
          `Question: ${questionPrompt}`,
          `Max Marks: ${maxMarks}`,
          `Official Expected Answer: ${expectedAnswer}`,
          markingCriteria ? `Marking Criteria / Rubric: ${markingCriteria}` : '',
          partialMarkRules ? `Partial Mark Rules: ${partialMarkRules}` : '',
          `Student Answer: ${studentAnswer}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              awardedMarks: { type: 'number' },
              feedback: { type: 'string' },
              missingPoints: { type: 'array', items: { type: 'string' } },
              confidence: { type: 'number' },
              needsReview: { type: 'boolean' },
            },
            required: ['awardedMarks', 'feedback', 'missingPoints', 'confidence', 'needsReview'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }, NO_SDK_RETRY)
    );
    const out = JSON.parse((interaction.output_text ?? '{}').trim());
    const clampedMarks = Math.max(0, Math.min(maxMarks, Math.round((Number(out.awardedMarks) || 0) * 2) / 2));
    const confidence = Math.max(0, Math.min(1, Number(out.confidence) || 0.5));
    res.json({
      awardedMarks: clampedMarks,
      maxMarks,
      feedback: typeof out.feedback === 'string' ? out.feedback : 'Provisional evaluation completed.',
      missingPoints: Array.isArray(out.missingPoints) ? out.missingPoints.slice(0, 6) : [],
      confidence,
      needsReview: Boolean(out.needsReview) || confidence < 0.75,
    });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ code: info.code, message: info.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI StudyMate server running on http://localhost:${PORT}`);
  });
}

startServer();
