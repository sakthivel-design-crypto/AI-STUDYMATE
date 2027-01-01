/**
 * POST /api/ai/important-qa — Gemini-backed Important Questions generator
 * (Tamil Nadu exam pattern: 1 / 2 / 5 / 16 marks).
 *
 * Kept out of server.ts (which is near the file-size limit); server.ts only
 * imports registerImportantQARoute and passes its existing helpers
 * (getAIClient / classifyGeminiError / withTransientRetry) as deps, mirroring
 * the youtube-questions / youtube-answers endpoints. No GEMINI_API_KEY ->
 * clean 503 NO_API_KEY from getAIClient, and the client falls back to the
 * local engine in src/utils/importantQA.ts.
 */
import type { Express, Request, Response } from 'express';
import type { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  detectSubject,
  type ImportantQAItem,
  type ImportantQASet,
  type MarkGroup,
} from '../src/utils/importantQA.js';
import type { LanguageOption, TranscriptSegment } from '../src/types.js';

export interface ImportantQADeps {
  getAIClient: (res: Response) => GoogleGenAI | null;
  classifyGeminiError: (err: unknown) => { status: number; code: string; message: string };
  withTransientRetry: <T>(fn: () => Promise<T>, maxRetries?: number, timeoutMs?: number) => Promise<T>;
  model: string;
  noSdkRetry: { maxRetries: number };
}

const segmentSchema = z.object({
  startSec: z.number().min(0).max(86400),
  durationSec: z.number().min(0).max(3600).default(5),
  text: z.string().min(1).max(1000),
});

const importantQAReqSchema = z
  .object({
    title: z.string().min(1).max(200),
    subject: z.string().min(1).max(100).optional(),
    language: z.enum(['english', 'tamil', 'simple_english']).default('english'),
    transcriptText: z.string().max(60000).optional(),
    segments: z.array(segmentSchema).max(400).optional(),
  })
  .refine(
    (d) => (d.transcriptText?.trim().length ?? 0) >= 40 || (d.segments?.length ?? 0) > 0,
    { message: 'transcriptText or segments required' }
  );

const LANGUAGE_RULES: Record<LanguageOption, string> = {
  english: 'Write EVERYTHING in clear, polished academic English.',
  tamil:
    'Write EVERYTHING in proper Tamil script (தமிழ் எழுத்து) only, suitable for a Tamil-medium student. ' +
    'Never use Tanglish or transliteration (do not write Tamil words in English letters). ' +
    'Universal technical terms, formulas, symbols and acronyms may remain in English in parentheses where helpful.',
  simple_english:
    'Write EVERYTHING in Simple English: short sentences, plain everyday words, one idea per sentence, brief examples a beginner can grasp.',
};

const MARK_COUNTS: Record<MarkGroup, { target: number; max: number; guide: string }> = {
  1: { target: 8, max: 10, guide: 'one crisp sentence / exact definition / key fact (15-30 words), single line' },
  2: { target: 6, max: 8, guide: 'short answer of 40-70 words with 2-3 clear points in "points"' },
  5: { target: 4, max: 5, guide: '130-190 words with "sections": Introduction, Key Points, Example or Applications, Conclusion; also fill "points"' },
  16: { target: 2, max: 3, guide: 'long exam essay of 450-700 words with "sections": Introduction, 3-5 subheading sections, Conclusion; also fill "points" with the main points' },
};

function itemSchema() {
  return {
    type: 'object',
    properties: {
      question: { type: 'string' },
      answer: { type: 'string' },
      points: { type: 'array', items: { type: 'string' } },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: { heading: { type: 'string' }, body: { type: 'string' } },
          required: ['heading', 'body'],
        },
      },
      timestampSec: { type: 'number' },
      topic: { type: 'string' },
      keywords: { type: 'array', items: { type: 'string' } },
    },
    required: ['question', 'answer', 'keywords'],
  } as const;
}

/* ---------------- Defensive normalization of AI JSON ---------------- */

function asString(value: unknown, max = 6000): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function asStringArray(value: unknown, maxItems: number, maxLen = 600): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => asString(v, maxLen)).filter(Boolean).slice(0, maxItems);
}

function normalizeItem(raw: unknown, marks: MarkGroup, index: number): ImportantQAItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const question = asString(r.question, 500);
  const answer = asString(r.answer, marks === 16 ? 9000 : 4000);
  if (!question || !answer) return null;
  const points = asStringArray(r.points, 8);
  const sections = Array.isArray(r.sections)
    ? r.sections
        .map((s) => {
          const sec = (s ?? {}) as Record<string, unknown>;
          return { heading: asString(sec.heading, 120), body: asString(sec.body, 3000) };
        })
        .filter((s) => s.heading && s.body)
        .slice(0, 8)
    : [];
  const keywords = asStringArray(r.keywords, 6, 60);
  return {
    id: `qa-${marks}m-${index + 1}`,
    marks,
    question,
    answer,
    ...(points.length > 0 ? { points } : {}),
    ...(sections.length > 0 ? { sections } : {}),
    ...(typeof r.timestampSec === 'number' && Number.isFinite(r.timestampSec)
      ? { timestampSec: Math.max(0, Math.round(r.timestampSec)) }
      : {}),
    ...(asString(r.topic, 120) ? { topic: asString(r.topic, 120) } : {}),
    keywords: keywords.length > 0 ? keywords : [asString(r.topic, 60) || 'Important'],
  };
}

export function normalizeImportantQASet(
  raw: unknown,
  fallback: { subject: string; language: LanguageOption }
): ImportantQASet | null {
  if (!raw || typeof raw !== 'object') return null;
  const root = raw as Record<string, unknown>;
  const rawGroups = (root.groups ?? {}) as Record<string, unknown>;
  const groups = {} as Record<MarkGroup, ImportantQAItem[]>;
  for (const marks of [1, 2, 5, 16] as MarkGroup[]) {
    const list = Array.isArray(rawGroups[String(marks)]) ? (rawGroups[String(marks)] as unknown[]) : [];
    groups[marks] = list
      .map((item, i) => normalizeItem(item, marks, i))
      .filter((item): item is ImportantQAItem => item !== null)
      .slice(0, MARK_COUNTS[marks].max)
      .map((item, i) => ({ ...item, id: `qa-${marks}m-${i + 1}` }));
    // A partial set would break the UI contract; signal failure so the
    // client uses the complete local set instead.
    if (groups[marks].length === 0) return null;
  }
  return {
    subject: asString(root.subject, 100) || fallback.subject,
    language: fallback.language,
    source: 'ai',
    groups,
    generatedAt: new Date().toISOString(),
  };
}

/* ---------------- Route ---------------- */

const cache = new Map<string, { data: ImportantQASet; expiresAt: number }>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function hashKey(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function registerImportantQARoute(app: Express, deps: ImportantQADeps): void {
  app.post('/api/ai/important-qa', async (req: Request, res: Response) => {
    const client = deps.getAIClient(res);
    if (!client) return; // 503 NO_API_KEY, same as other AI endpoints
    const parsed = importantQAReqSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Invalid important questions request.' });
      return;
    }
    const { title, language } = parsed.data;
    const segments: TranscriptSegment[] = parsed.data.segments ?? [];
    const transcript = (
      segments.length > 0
        ? segments
            .slice(0, 300)
            .map((s) => `[${Math.floor(s.startSec / 60)}:${String(Math.floor(s.startSec % 60)).padStart(2, '0')}] ${s.text}`)
            .join('\n')
        : (parsed.data.transcriptText ?? '')
    ).slice(0, 24000);
    const subject =
      parsed.data.subject?.trim() ||
      detectSubject(title, segments.length > 0 ? segments : [{ startSec: 0, durationSec: 0, text: transcript }]);

    const cacheKey = `iqa:${language}:${hashKey(`${title}|${subject}|${transcript}`)}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      res.json(cached.data);
      return;
    }

    const countsLine = ([1, 2, 5, 16] as MarkGroup[])
      .map((m) => `- "${m}": exactly ${MARK_COUNTS[m].target} questions; each answer: ${MARK_COUNTS[m].guide}.`)
      .join('\n');

    try {
      const interaction = await deps.withTransientRetry(
        () =>
          client.interactions.create(
            {
              model: deps.model,
              system_instruction: [
                'You are AI StudyMate generating IMPORTANT EXAM QUESTIONS WITH ANSWERS for Tamil Nadu school students (TN Board pattern), strictly from the provided video transcript.',
                `Subject: ${subject}. Every question must be a subject-related exam question about a concept, definition, formula, process, type, application or comparison in the transcript — never ask what was said at a timestamp, and never mention the video, teacher or transcript in questions or answers.`,
                'Generate these mark groups:',
                countsLine,
                'Ground every answer in the transcript; do not invent facts, values or examples that contradict it. Include topic, 3-5 keywords, and timestampSec (seconds, from the [m:ss] markers when present) for each item.',
                LANGUAGE_RULES[language],
                'Return only JSON matching the schema: { subject, groups: { "1": [...], "2": [...], "5": [...], "16": [...] } }.',
              ].join('\n'),
              input: `Video title: ${title}\nSubject: ${subject}\n\nTranscript:\n${transcript}`,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    subject: { type: 'string' },
                    groups: {
                      type: 'object',
                      properties: {
                        '1': { type: 'array', items: itemSchema() },
                        '2': { type: 'array', items: itemSchema() },
                        '5': { type: 'array', items: itemSchema() },
                        '16': { type: 'array', items: itemSchema() },
                      },
                      required: ['1', '2', '5', '16'],
                    },
                  },
                  required: ['subject', 'groups'],
                },
              },
              generation_config: { thinking_level: 'minimal', max_output_tokens: 5500 },
              store: false,
            },
            deps.noSdkRetry
          ),
        1,
        50000
      );

      const rawText = String(
        (interaction as { output_text?: string })?.output_text ?? ''
      ).trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
      let rawJson: unknown = null;
      try {
        rawJson = JSON.parse(rawText);
      } catch {
        rawJson = null;
      }
      const set = normalizeImportantQASet(rawJson, { subject, language });
      if (!set) {
        res.status(502).json({
          code: 'EMPTY_OUTPUT',
          message: 'AI returned an incomplete important questions set. Please retry.',
        });
        return;
      }
      if (cache.size >= 100) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      cache.set(cacheKey, { data: set, expiresAt: Date.now() + CACHE_TTL_MS });
      res.json(set);
    } catch (err) {
      const info = deps.classifyGeminiError(err);
      res.status(info.status).json({ code: info.code, message: info.message });
    }
  });
}
