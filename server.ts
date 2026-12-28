import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';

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

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Bounded server-side cache to avoid duplicate Gemini calls for the same document + mode + language
const SUMMARY_CACHE_MAX = 200;
const summaryCache = new Map<string, { content: string; createdAt: number }>();

function setSummaryCache(key: string, content: string) {
  if (summaryCache.size >= SUMMARY_CACHE_MAX) {
    const oldestKey = summaryCache.keys().next().value;
    if (oldestKey) summaryCache.delete(oldestKey);
  }
  summaryCache.set(key, { content, createdAt: Date.now() });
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
    .array(z.enum(['mcq', 'true_false', 'fill_blank', 'match', 'short_answer']))
    .min(1)
    .max(5),
  excludePrompts: z.array(z.string().max(300)).max(60).optional(),
  documentExcerpt: z.string().max(12000).optional(),
});

const flashcardsReqSchema = z.object({
  title: z.string().min(1).max(140),
  sourceText: z.string().min(20).max(20000),
  count: z.number().int().min(3).max(20).default(8),
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20mb' }));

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
      })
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
      })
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
      })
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
                type: { type: 'string', enum: ['mcq', 'true_false', 'fill_blank', 'match', 'short_answer'] },
                prompt: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctAnswer: { type: 'string' },
                explanation: { type: 'string' },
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
      })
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
      })
    );
    const raw = (interaction.output_text ?? '[]').trim();
    const cards = JSON.parse(raw);
    res.json({ cards: Array.isArray(cards) ? cards : [] });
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
