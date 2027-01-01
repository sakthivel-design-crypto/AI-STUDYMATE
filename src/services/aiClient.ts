import type {
  AnswerKeyQuestion,
  AnswerMarksOption,
  AnswerStyle,
  Citation,
  DifficultyLevel,
  DocumentChunk,
  FlowchartData,
  FlowchartType,
  GeneratedAnswerItem,
  GeneratedQuestionItem,
  LanguageOption,
  MindMapData,
  ParagraphActionType,
  QuestionType,
  QuizQuestion,
  SummaryMode,
  TranscriptSegment,
  TutorMode,
  YouTubeContentMode,
  YouTubeQuestionType,
} from '../types';
import type { ImportantQASet } from '../utils/importantQA';

export type { ImportantQAItem, ImportantQASet, MarkGroup } from '../utils/importantQA';

export interface YouTubeFallbackMeta {
  videoId?: string;
  title?: string;
  author?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  /** Server oEmbed/noembed verdict (advisory): 'unavailable' = both
   *  probes 404 from server egress — private/deleted OR region-blocked,
   *  so it must not stop the Gemini video-notes fallback. */
  publicStatus?: 'public' | 'unavailable' | 'unknown';
  /** Server-computed: run /api/youtube/video-notes for this failure. */
  fallbackEligible?: boolean;
}

export class AiServiceError extends Error {
  code: string;
  status: number;
  meta?: YouTubeFallbackMeta;
  constructor(message: string, code = 'UNAVAILABLE', status = 500, meta?: YouTubeFallbackMeta) {
    super(message);
    this.code = code;
    this.status = status;
    this.meta = meta;
  }
}

/* ------------------------------------------------------------------ */
/* Tutor reply parsing (shared by server.ts and the client)            */
/*                                                                     */
/* The tutor endpoint returns plain Markdown — no strict JSON schema   */
/* (that was the timeout bottleneck). Follow-up questions are an       */
/* optional trailing "FOLLOW_UPS: q1 | q2" line, parsed leniently:    */
/* if the model omits or mangles it, the answer still stands alone.    */
/* ------------------------------------------------------------------ */

export function parseTutorReply(raw: string): { answer: string; followUps: string[] } {
  let text = (raw ?? '').trim();
  if (!text) return { answer: '', followUps: [] };

  // Strip a wrapping code fence, if any.
  const fenced = text.match(/^```(?:json|markdown|md)?\s*\n?([\s\S]*?)\n?```$/);
  if (fenced) text = fenced[1].trim();

  // Legacy structured-JSON shape: { "answer": "...", "followUps": [...] }
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as { answer?: unknown; followUps?: unknown };
      if (typeof parsed.answer === 'string' && parsed.answer.trim()) {
        return {
          answer: parsed.answer.trim(),
          followUps: Array.isArray(parsed.followUps)
            ? parsed.followUps.filter((f): f is string => typeof f === 'string' && Boolean(f.trim())).map((f) => f.trim()).slice(0, 3)
            : [],
        };
      }
    } catch {
      // Not JSON after all — fall through to plain-Markdown handling.
    }
  }

  // Optional trailing follow-ups marker, either pipe-separated on one
  // line ("FOLLOW_UPS: q1 | q2") or a small bulleted section.
  const marker = text.match(/\n[ \t]*(?:FOLLOW[_ ]?UPS?|Follow-up questions?)[ \t]*:[ \t]*([\s\S]*)$/i);
  if (marker) {
    const tail = marker[1].trim();
    const followUps = tail
      .split(/\n|\|/)
      .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
      .filter((line) => line.length > 3 && line.length <= 160)
      .slice(0, 3);
    const answer = text.slice(0, marker.index).trim();
    if (answer) return { answer, followUps };
  }

  return { answer: text, followUps: [] };
}

/**
 * A tutor answer is usable only if it carries real teaching content.
 * Empty/whitespace, punctuation-only, and degenerate placeholder text the
 * model or an upstream layer sometimes emits instead of an answer
 * ("I did not receive any response text. Please retry.") all count as
 * empty, so callers retry instead of ever showing them as the reply.
 * Short-but-real answers ("42", "H₂O") stay usable.
 */
const DEGENERATE_TUTOR_PATTERNS: RegExp[] = [
  /did not receive (any )?response/i,
  /no response (text|was|received)/i,
  /empty (reply|response|answer|output)/i,
  /^(please )?(retry|try again)[.!]?$/i,
  /^i (cannot|can't|am unable to) (answer|respond|help)/i,
];

export function isUsableTutorAnswer(raw: string | null | undefined): boolean {
  const text = (raw ?? '').trim();
  if (!text) return false;
  // Must contain at least one letter or digit (any script).
  if (!/[\p{L}\p{N}]/u.test(text)) return false;
  if (text.length <= 220 && DEGENERATE_TUTOR_PATTERNS.some((p) => p.test(text))) {
    return false;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Keyed in-flight dedupe + result cache                               */
/*                                                                     */
/* One factory run per key at a time: concurrent callers (double       */
/* effects, remounts, tab switches) join the same promise instead of  */
/* firing a second generation. Successful results are cached per key  */
/* (e.g. video + language); `force` bypasses the cache (Regenerate    */
/* button) but still joins an in-flight run. Failures are not cached, */
/* so an explicit retry can run again.                                 */
/* ------------------------------------------------------------------ */

export interface KeyedDedupe<T> {
  run: (key: string, factory: () => Promise<T>, opts?: { force?: boolean }) => Promise<T>;
  peek: (key: string) => T | undefined;
  hasInFlight: (key: string) => boolean;
}

export function createKeyedDedupe<T>(): KeyedDedupe<T> {
  const cache = new Map<string, T>();
  const inFlight = new Map<string, Promise<T>>();
  return {
    run(key, factory, opts) {
      const existing = inFlight.get(key);
      if (existing) return existing;
      if (!opts?.force && cache.has(key)) return Promise.resolve(cache.get(key) as T);
      const promise = (async () => {
        const value = await factory();
        cache.set(key, value);
        return value;
      })().finally(() => {
        if (inFlight.get(key) === promise) inFlight.delete(key);
      });
      inFlight.set(key, promise);
      return promise;
    },
    peek: (key) => cache.get(key),
    hasInFlight: (key) => inFlight.has(key),
  };
}

/* ------------------------------------------------------------------ */
/* Local tutor fallback — only when live AI is truly unreachable.      */
/* Clearly labelled, structured and helpful; never a bare refusal.     */
/* ------------------------------------------------------------------ */

const LOCAL_GLOSSARY: Array<{ match: RegExp; en: string; ta: string }> = [
  {
    match: /\brag\b|retrieval[- ]augmented/i,
    en: '**RAG (Retrieval-Augmented Generation)** is a technique where an AI model first *retrieves* relevant documents from a knowledge base (your PDFs, notes, or a database) and then *generates* its answer using those documents as context. This makes answers more accurate, up-to-date, and traceable to sources, instead of relying only on what the model memorised during training.',
    ta: '**RAG (Retrieval-Augmented Generation)** என்பது, AI மாதிரி முதலில் அறிவுத் தளத்திலிருந்து (உங்கள் PDF, குறிப்புகள் அல்லது தரவுத்தளம்) தொடர்புடைய ஆவணங்களை *மீட்டெடுத்து*, பின்னர் அவற்றையே சூழலாகப் பயன்படுத்தி விடையை *உருவாக்கும்* முறையாகும். இதனால் விடைகள் துல்லியமாகவும், மூலத்துடன் சரிபார்க்கக்கூடியதாகவும் இருக்கும்.',
  },
  {
    match: /\bllm\b|large language model/i,
    en: 'An **LLM (Large Language Model)** is an AI model trained on huge amounts of text to understand and generate human language. It predicts the most likely next words based on context, which lets it answer questions, summarise, translate, and write code.',
    ta: '**LLM (Large Language Model)** என்பது மனித மொழியைப் புரிந்துகொண்டு உருவாக்கப் பெருமளவு உரையில் பயிற்றுவிக்கப்பட்ட AI மாதிரியாகும்.',
  },
  {
    match: /\bapi\b/i,
    en: 'An **API (Application Programming Interface)** is a set of rules that lets two software programs talk to each other — one sends a request in an agreed format, the other returns a response.',
    ta: '**API** என்பது இரண்டு மென்பொருள்கள் ஒன்றுடன் ஒன்று தொடர்பு கொள்ள உதவும் விதிகளின் தொகுப்பாகும்.',
  },
  {
    match: /\bram\b|\brom\b/i,
    en: '**RAM** is fast, temporary (volatile) memory that holds data the CPU is currently using — it clears when power goes off. **ROM** is permanent (non-volatile) memory that stores startup instructions and keeps its data without power.',
    ta: '**RAM** என்பது CPU தற்போது பயன்படுத்தும் தரவை வைத்திருக்கும் வேகமான தற்காலிக நினைவகம்; மின்சாரம் நின்றால் அழிந்துவிடும். **ROM** என்பது தொடக்க வழிமுறைகளை நிரந்தரமாகச் சேமிக்கும் நினைவகம்.',
  },
  {
    match: /photosynthesis/i,
    en: '**Photosynthesis** is how green plants make food: using sunlight, water, and carbon dioxide, the chlorophyll in leaves produces glucose (food) and releases oxygen. Equation: 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂.',
    ta: '**ஒளிச்சேர்க்கை** என்பது பசுந்தாவரங்கள் சூரிய ஒளி, நீர் மற்றும் கார்பன் டை ஆக்சைடைப் பயன்படுத்தி குளுக்கோஸ் (உணவு) தயாரித்து ஆக்சிஜனை வெளியிடும் செயல்முறையாகும்.',
  },
];

export function buildLocalTutorFallback(question: string, language: LanguageOption): string {
  const q = question.trim();
  const hit = LOCAL_GLOSSARY.find((g) => g.match.test(q));
  if (language === 'tamil') {
    return [
      '⚠️ **உள்ளூர் (ஆஃப்லைன்) விடை — நேரடி AI சேவையை இப்போது அடைய முடியவில்லை.** கீழே உள்ளது உங்களுக்கு உதவும் அடிப்படை விளக்கம்; முழு AI விடைக்கு **மீண்டும் முயற்சி (Retry)** பொத்தானை அழுத்தவும்.',
      '',
      hit ? hit.ta : `**உங்கள் கேள்வி:** ${q}`,
      '',
      '**எப்படிப் புரிந்துகொள்வது:**',
      '1. கேள்வியில் உள்ள முக்கியச் சொற்களை அடையாளம் காணுங்கள்.',
      '2. ஒவ்வொரு சொல்லின் வரையறையையும் ஒரு வாக்கியத்தில் எழுதுங்கள்.',
      '3. ஒரு எளிய உதாரணத்துடன் அதை இணைத்துப் பாருங்கள்.',
      '4. இறுதியில், உங்கள் சொந்த வார்த்தைகளில் சுருக்கமாகச் சொல்லிப் பாருங்கள்.',
    ].join('\n');
  }
  return [
    '⚠️ **Local (offline) answer — live AI could not be reached right now.** Here is a helpful starting explanation; tap **Retry** for the full Black Panther AI answer.',
    '',
    hit ? hit.en : `**Your question:** ${q}`,
    '',
    '**How to build the full answer:**',
    '1. Pick out the key terms in the question.',
    '2. Write a one-line definition for each key term.',
    '3. Connect them with one simple real-life example.',
    '4. Finish by restating the idea in your own words — if you can, you have understood it.',
    '',
    '**Quick self-check:** Can you explain it to a friend in 30 seconds without looking?',
  ].join('\n');
}

// Client-side response cache & in-flight deduplication to avoid duplicate network calls
const clientCache = new Map<string, { data: unknown; expiresAt: number }>();
const clientInFlight = new Map<string, Promise<unknown>>();
const CLIENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
// v15: cacheable AI results also persist in localStorage (7 days, hashed
// key) so re-testing the same document/video never re-burns Gemini quota.
const LS_CACHE_PREFIX = 'studymate_ai_cache_v1:';
const LS_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
function hashCacheKey(key: string): string {
  let h1 = 5381; let h2 = 52711;
  for (let i = 0; i < key.length; i += 1) { h1 = ((h1 << 5) + h1 + key.charCodeAt(i)) >>> 0; h2 = ((h2 << 5) + h2) ^ key.charCodeAt(i); }
  return `${h1.toString(36)}_${(h2 >>> 0).toString(36)}_${key.length}`;
}
function readPersistedCache(key: string): unknown | undefined {
  try {
    const raw = localStorage.getItem(LS_CACHE_PREFIX + hashCacheKey(key));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { data: unknown; expiresAt: number };
    if (!parsed || Date.now() > parsed.expiresAt) { localStorage.removeItem(LS_CACHE_PREFIX + hashCacheKey(key)); return undefined; }
    return parsed.data;
  } catch { return undefined; }
}
function writePersistedCache(key: string, data: unknown): void {
  try {
    const raw = JSON.stringify({ data, expiresAt: Date.now() + LS_CACHE_TTL_MS });
    if (raw.length > 400_000) return;
    localStorage.setItem(LS_CACHE_PREFIX + hashCacheKey(key), raw);
  } catch { /* storage full — in-memory cache still works */ }
}

function makeKey(url: string, body: unknown): string {
  try {
    return `${url}:${JSON.stringify(body)}`;
  } catch {
    return url;
  }
}

async function postJson<T>(
  url: string,
  body: unknown,
  timeoutMs = 30000,
  opts?: { cacheable?: boolean; signal?: AbortSignal }
): Promise<T> {
  const key = opts?.cacheable ? makeKey(url, body) : '';
  if (key) {
    const cached = clientCache.get(key);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data as T;
    }
    const persisted = readPersistedCache(key);
    if (persisted !== undefined) {
      clientCache.set(key, { data: persisted, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS });
      return persisted as T;
    }
    const existing = clientInFlight.get(key);
    if (existing) return existing as Promise<T>;
  }

  const execute = async (): Promise<T> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    opts?.signal?.addEventListener('abort', onExternalAbort, { once: true });

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      if (opts?.signal?.aborted) {
        throw new AiServiceError('Request cancelled.', 'CANCELLED', 499);
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new AiServiceError(
          'AI response took too long. Showing grounded local notes instead — you can retry anytime.',
          'TIMEOUT',
          504
        );
      }
      throw new AiServiceError(
        'Network unavailable. You appear to be offline — cached notes remain accessible.',
        'OFFLINE',
        0
      );
    } finally {
      window.clearTimeout(timer);
      opts?.signal?.removeEventListener('abort', onExternalAbort);
    }
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const meta: YouTubeFallbackMeta | undefined =
        payload?.videoId || payload?.title || payload?.author || payload?.thumbnailUrl ||
        payload?.publicStatus || typeof payload?.fallbackEligible === 'boolean'
          ? {
              videoId: typeof payload.videoId === 'string' ? payload.videoId : undefined,
              title: typeof payload.title === 'string' ? payload.title : undefined,
              author: typeof payload.author === 'string' ? payload.author : undefined,
              durationSec: typeof payload.durationSec === 'number' ? payload.durationSec : undefined,
              thumbnailUrl: typeof payload.thumbnailUrl === 'string' ? payload.thumbnailUrl : undefined,
              publicStatus:
                payload.publicStatus === 'public' ||
                payload.publicStatus === 'unavailable' ||
                payload.publicStatus === 'unknown'
                  ? payload.publicStatus
                  : undefined,
              fallbackEligible:
                typeof payload.fallbackEligible === 'boolean' ? payload.fallbackEligible : undefined,
            }
          : undefined;
      throw new AiServiceError(
        payload?.message || 'AI request failed.',
        payload?.code || 'UNAVAILABLE',
        res.status,
        meta
      );
    }
    if (key) {
      if (clientCache.size >= 80) {
        const first = clientCache.keys().next().value;
        if (first) clientCache.delete(first);
      }
      clientCache.set(key, { data: payload, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS });
      writePersistedCache(key, payload);
    }
    return payload as T;
  };

  if (key) {
    const promise = execute().finally(() => {
      clientInFlight.delete(key);
    });
    clientInFlight.set(key, promise);
    return promise;
  }
  return execute();
}

/**
 * Progressive SSE streaming client for ultra-fast perceived latency.
 * Calls `onDelta(text)` immediately as tokens arrive.
 */
export async function streamAiText(params: {
  kind: 'youtube_content' | 'paragraph_action' | 'pdf_summary' | 'tutor_reply';
  language: LanguageOption;
  title?: string;
  mode?: string;
  action?: ParagraphActionType;
  text: string;
  question?: string;
  hintsFirst?: boolean;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  onDelta: (accumulated: string, chunk: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  // Never hang silently: abort if no token arrives for 30s, or the whole
  // stream runs past 55s (safely under the 60s serverless limit). The
  // inactivity timer resets on every delta, so long healthy streams pass.
  const controller = new AbortController();
  let timedOut = false;
  let inactivityTimer: number | undefined;
  const armInactivityTimer = () => {
    window.clearTimeout(inactivityTimer);
    inactivityTimer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30000);
  };
  const overallTimer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 55000);
  const onExternalAbort = () => controller.abort();
  params.signal?.addEventListener('abort', onExternalAbort, { once: true });
  armInactivityTimer();

  let res: Response;
  try {
    res = await fetch('/api/ai/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: params.kind,
        language: params.language,
        title: params.title,
        mode: params.mode,
        action: params.action,
        text: params.text.slice(0, 42000),
        question: params.question,
        hintsFirst: params.hintsFirst,
        history: params.history?.slice(-8),
      }),
      signal: controller.signal,
    });
  } catch (err) {
    window.clearTimeout(inactivityTimer);
    window.clearTimeout(overallTimer);
    params.signal?.removeEventListener('abort', onExternalAbort);
    if (timedOut) {
      throw new AiServiceError('AI response took too long. Please retry in a moment.', 'TIMEOUT', 504);
    }
    if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new AiServiceError('Request cancelled.', 'CANCELLED', 499);
    }
    throw new AiServiceError('Network unavailable. Showing local grounded notes.', 'OFFLINE', 0);
  }

  if (!res.ok || !res.body) {
    window.clearTimeout(inactivityTimer);
    window.clearTimeout(overallTimer);
    params.signal?.removeEventListener('abort', onExternalAbort);
    const payload = await res.json().catch(() => ({}));
    throw new AiServiceError(
      payload?.message || 'Streaming AI request failed.',
      payload?.code || 'UNAVAILABLE',
      res.status
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  try {
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    armInactivityTimer();
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonText = line.slice(5).trim();
      if (!jsonText) continue;
      let event: { delta?: string; done?: boolean; error?: string; code?: string };
      try {
        event = JSON.parse(jsonText);
      } catch {
        continue;
      }
      if (event.error) {
        throw new AiServiceError(event.error, event.code || 'UNAVAILABLE', 503);
      }
      if (event.delta) {
        accumulated += event.delta;
        params.onDelta(accumulated, event.delta);
      }
    }
  }
  } catch (err) {
    if (err instanceof AiServiceError) throw err;
    if (timedOut) {
      throw new AiServiceError('AI response took too long. Please retry in a moment.', 'TIMEOUT', 504);
    }
    if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new AiServiceError('Request cancelled.', 'CANCELLED', 499);
    }
    throw new AiServiceError('Network unavailable. Showing local grounded notes.', 'OFFLINE', 0);
  } finally {
    window.clearTimeout(inactivityTimer);
    window.clearTimeout(overallTimer);
    params.signal?.removeEventListener('abort', onExternalAbort);
  }
  return accumulated.trim();
}

export async function requestOcrForPage(
  pageNumber: number,
  imageBase64: string,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/jpeg'
): Promise<string> {
  const data = await postJson<{ text: string }>('/api/ai/ocr', {
    pageNumber,
    imageBase64,
    mimeType,
  });
  return data.text ?? '';
}

export async function requestEmbeddings(texts: string[]): Promise<number[][]> {
  const data = await postJson<{ embeddings: number[][] }>('/api/ai/embed', {
    texts: texts.slice(0, 24),
  });
  return data.embeddings ?? [];
}

export async function requestSummary(params: {
  docHash: string;
  fileName: string;
  mode: SummaryMode;
  language: LanguageOption;
  chunks: DocumentChunk[];
  forceRegenerate?: boolean;
}): Promise<{ content: string; cached: boolean; source: 'ai' }> {
  return postJson(
    '/api/ai/summarize',
    {
      docHash: params.docHash,
      fileName: params.fileName,
      mode: params.mode,
      language: params.language,
      chunks: params.chunks.slice(0, 32).map((c) => ({
        pageStart: c.pageStart,
        pageEnd: c.pageEnd,
        text: c.text.slice(0, 8000),
      })),
      forceRegenerate: params.forceRegenerate,
    },
    30000,
    { cacheable: !params.forceRegenerate }
  );
}

export async function requestDocumentChat(params: {
  fileName: string;
  question: string;
  style: AnswerStyle;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  relevantChunks: DocumentChunk[];
}): Promise<{ answer: string; citations: Citation[] }> {
  return postJson('/api/ai/chat', {
    fileName: params.fileName,
    question: params.question,
    style: params.style,
    history: params.history.slice(-6),
    relevantChunks: params.relevantChunks.map((c) => ({
      pageStart: c.pageStart,
      pageEnd: c.pageEnd,
      text: c.text.slice(0, 6000),
    })),
  });
}

export async function requestAiQuizQuestions(params: {
  subjectId: string;
  subjectName: string;
  topic: string;
  difficulty: DifficultyLevel;
  count: number;
  questionTypes: QuestionType[];
  excludePrompts?: string[];
  documentExcerpt?: string;
}): Promise<QuizQuestion[]> {
  const data = await postJson<{
    questions: Array<Omit<QuizQuestion, 'id' | 'subjectId' | 'topic' | 'difficulty'>>;
  }>('/api/ai/quiz', params, 30000, { cacheable: true });

  return (data.questions ?? []).map((q, idx) => ({
    ...q,
    id: `ai_${Date.now()}_${idx}`,
    subjectId: params.subjectId,
    topic: params.topic,
    difficulty: params.difficulty,
  }));
}

export async function requestAiFlashcards(params: {
  title: string;
  sourceText: string;
  count?: number;
}): Promise<Array<{ question: string; answer: string; hint?: string }>> {
  const data = await postJson<{
    cards: Array<{ question: string; answer: string; hint?: string }>;
  }>('/api/ai/flashcards', {
    title: params.title,
    sourceText: params.sourceText.slice(0, 18000),
    count: params.count ?? 8,
  }, 30000, { cacheable: true });
  return data.cards ?? [];
}

export interface YouTubeTranscriptResponse {
  videoId: string;
  title: string;
  author: string;
  durationSec?: number;
  thumbnailUrl?: string;
  segments: TranscriptSegment[];
  fullText: string;
  source: 'youtube_captions' | 'audio_transcription' | 'manual_paste' | 'ai_video_summary';
  aiVideoSummary?: boolean;
  notice?: string;
  captionLanguage?: string;
  isAutoGenerated?: boolean;
  strategy?: string;
  detectedLanguage?: 'tamil' | 'english' | 'other';
  languageOption?: LanguageOption;
  languageCode?: string;
  languageLabel?: string;
}

export type YouTubePreferredLang = 'auto' | 'en' | 'ta' | 'hi';

export async function requestYouTubeTranscript(params: {
  url: string;
  preferredLang?: YouTubePreferredLang;
}): Promise<YouTubeTranscriptResponse> {
  // Server tries several caption strategies (deadline ~35s).
  return postJson('/api/youtube/transcript', { preferredLang: 'auto', ...params }, 42000, { cacheable: true });
}

/** v16: captions unavailable -> Gemini watches the public video once and
 *  returns timestamped AI study notes (labelled, not verbatim transcript).
 *  Runs for NO_CAPTIONS / TRANSCRIPT_BLOCKED / VIDEO_UNAVAILABLE-classified
 *  failures too (captions-disabled videos land in the last one, and
 *  oEmbed/noembed both 404 for region-blocked videos from server
 *  egress, so probes are advisory — Gemini is the final arbiter).
 *  One lite call, server+client cached and deduped, probe-unavailable
 *  failures negative-cached server-side: no extra quota on re-clicks. */
export async function requestYouTubeVideoNotes(params: {
  url: string;
  preferredLang?: YouTubePreferredLang;
}): Promise<YouTubeTranscriptResponse> {
  return postJson('/api/youtube/video-notes', { preferredLang: 'auto', ...params }, 58000, { cacheable: true });
}

export async function requestYouTubeContent(params: {
  title: string;
  mode: YouTubeContentMode;
  language: LanguageOption;
  segments: TranscriptSegment[];
  signal?: AbortSignal;
}): Promise<{ content: string; source: 'ai' }> {
  return postJson(
    '/api/ai/youtube-content',
    {
      title: params.title,
      mode: params.mode,
      language: params.language,
      segments: params.segments.slice(0, 350),
    },
    30000,
    { cacheable: true, signal: params.signal }
  );
}

export async function requestYouTubeQuestions(params: {
  title: string;
  language: LanguageOption;
  languageLabel?: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'exam';
  count: number;
  questionTypes: YouTubeQuestionType[];
  segments: TranscriptSegment[];
  signal?: AbortSignal;
}): Promise<{ questions: GeneratedQuestionItem[] }> {
  return postJson(
    '/api/ai/youtube-questions',
    {
      title: params.title,
      language: params.language,
      ...(params.languageLabel ? { languageLabel: params.languageLabel } : {}),
      difficulty: params.difficulty,
      count: params.count,
      questionTypes: params.questionTypes,
      segments: params.segments.slice(0, 300),
    },
    32000,
    { cacheable: true, signal: params.signal }
  );
}

export async function requestYouTubeAnswers(params: {
  title: string;
  language: LanguageOption;
  languageLabel?: string;
  marks?: AnswerMarksOption;
  questions: GeneratedQuestionItem[];
  segments: TranscriptSegment[];
  signal?: AbortSignal;
}): Promise<{ answers: GeneratedAnswerItem[] }> {
  return postJson(
    '/api/ai/youtube-answers',
    {
      title: params.title,
      language: params.language,
      ...(params.languageLabel ? { languageLabel: params.languageLabel } : {}),
      marks: params.marks ?? 2,
      questions: params.questions.map((q) => ({
        number: q.number,
        type: String(q.type),
        marks: params.marks ?? q.marks,
        prompt: q.prompt,
      })),
      segments: params.segments.slice(0, 300),
    },
    55000,
    { cacheable: true, signal: params.signal }
  );
}

export async function requestParagraphAction(params: {
  title: string;
  action: ParagraphActionType;
  language: LanguageOption;
  text: string;
  signal?: AbortSignal;
}): Promise<{ content: string }> {
  return postJson(
    '/api/ai/paragraph-action',
    {
      title: params.title,
      action: params.action,
      language: params.language,
      text: params.text.slice(0, 5500),
    },
    24000,
    { cacheable: true, signal: params.signal }
  );
}

export async function requestMindMap(params: {
  title: string;
  sourceText: string;
  language: LanguageOption;
  languageLabel?: string;
  branchFocus?: string;
  signal?: AbortSignal;
}): Promise<MindMapData> {
  return postJson(
    '/api/ai/mindmap',
    {
      title: params.title,
      sourceText: params.sourceText.slice(0, 32000),
      language: params.language,
      ...(params.languageLabel ? { languageLabel: params.languageLabel } : {}),
      ...(params.branchFocus ? { branchFocus: params.branchFocus } : {}),
    },
    32000,
    { cacheable: !params.branchFocus, signal: params.signal }
  );
}

export async function requestFlowchart(params: {
  title: string;
  sourceText: string;
  flowType: FlowchartType;
  language: LanguageOption;
  languageLabel?: string;
  signal?: AbortSignal;
}): Promise<FlowchartData> {
  return postJson(
    '/api/ai/flowchart',
    {
      title: params.title,
      sourceText: params.sourceText.slice(0, 32000),
      flowType: params.flowType,
      language: params.language,
      ...(params.languageLabel ? { languageLabel: params.languageLabel } : {}),
    },
    32000,
    { cacheable: true, signal: params.signal }
  );
}

export interface TutorReplyResult {
  answer: string;
  citations: Citation[];
  followUps: string[];
  /** 'ai' for a live model answer, 'local_fallback' for the labelled offline answer. */
  source: 'ai' | 'local_fallback';
}

const TUTOR_RETRYABLE_CODES = new Set(['EMPTY_OUTPUT', 'TIMEOUT', 'OFFLINE', 'UNAVAILABLE']);

/**
 * Black Panther tutor reply — NEVER empty.
 *
 * The server already races two models and retries internally; on top of
 * that this client retries (up to 2 extra attempts) on empty/degenerate
 * answers, timeouts and transient network/server failures. Only a user
 * cancellation throws. If every attempt fails, the result is the clearly
 * labelled local answer (source: 'local_fallback') so the UI can show a
 * real explanation plus a Retry button — never a bare "please retry".
 */
export async function requestTutorReply(params: {
  question: string;
  mode: TutorMode;
  language: LanguageOption;
  hintsFirst: boolean;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  documentName?: string;
  documentChunks?: DocumentChunk[];
  signal?: AbortSignal;
}): Promise<TutorReplyResult> {
  const body = {
    question: params.question,
    mode: params.mode,
    language: params.language,
    hintsFirst: params.hintsFirst,
    history: params.history.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 1500) })),
    ...(params.documentName ? { documentName: params.documentName } : {}),
    ...(params.documentChunks && params.documentChunks.length > 0
      ? {
          documentChunks: params.documentChunks.slice(0, 4).map((c) => ({
            pageStart: c.pageStart,
            pageEnd: c.pageEnd,
            text: c.text.slice(0, 4000),
          })),
        }
      : {}),
  };

  // Server budget: model race (~20s) + up to two shorter retries (~13s +
  // ~11s) inside the 60s serverless limit, so the first attempt gets 52s.
  // Client retries get less and stop once ~80s total has elapsed.
  const attemptTimeoutsMs = [45000, 25000]; // v15: one retry max, quota-saver
  const startedAt = Date.now();
  let lastError: unknown = null;

  for (let attempt = 0; attempt < attemptTimeoutsMs.length; attempt += 1) {
    if (params.signal?.aborted) {
      throw new AiServiceError('Request cancelled.', 'CANCELLED', 499);
    }
    try {
      const data = await postJson<{
        answer?: string;
        citations?: Citation[];
        followUps?: string[];
        source?: string;
      }>('/api/ai/tutor', body, attemptTimeoutsMs[attempt], { signal: params.signal });

      // Lenient: strip any follow-ups marker the server left in the answer.
      const parsed = parseTutorReply(data.answer ?? '');
      if (!isUsableTutorAnswer(parsed.answer)) {
        throw new AiServiceError('Black Panther returned an empty reply.', 'EMPTY_OUTPUT', 502);
      }
      return {
        answer: parsed.answer,
        citations: Array.isArray(data.citations) ? data.citations : [],
        followUps: (Array.isArray(data.followUps) && data.followUps.length > 0
          ? data.followUps
          : parsed.followUps
        ).slice(0, 3),
        source: data.source === 'local_fallback' ? 'local_fallback' : 'ai',
      };
    } catch (err) {
      if (params.signal?.aborted || (err as { code?: string })?.code === 'CANCELLED') {
        throw new AiServiceError('Request cancelled.', 'CANCELLED', 499);
      }
      lastError = err;
      const code = (err as { code?: string })?.code ?? '';
      const status = (err as { status?: number })?.status ?? 0;
      const retryable =
        TUTOR_RETRYABLE_CODES.has(code) || status === 502 || status === 503 || status === 504;
      const elapsedMs = Date.now() - startedAt;
      if (!retryable || attempt === attemptTimeoutsMs.length - 1 || elapsedMs > 60000) {
        break;
      }
      // Brief backoff; a fresh attempt often succeeds after an empty blip.
      await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 700 : 1600));
    }
  }

  // Every live attempt failed: labelled local answer, never an empty reply.
  void lastError;
  return {
    answer: buildLocalTutorFallback(params.question, params.language),
    citations: (params.documentChunks ?? []).slice(0, 3).map((c) => ({
      fileName: params.documentName || 'Document',
      pageStart: c.pageStart,
      pageEnd: c.pageEnd,
      excerpt: c.text.slice(0, 180),
    })),
    followUps: [],
    source: 'local_fallback',
  };
}

export async function requestParseAnswerKey(params: {
  assignmentTitle: string;
  rawText: string;
}): Promise<{ questions: AnswerKeyQuestion[] }> {
  const data = await postJson<{
    questions: Array<Omit<AnswerKeyQuestion, 'id'>>;
  }>('/api/ai/parse-answer-key', {
    assignmentTitle: params.assignmentTitle,
    rawText: params.rawText.slice(0, 30000),
  });
  return {
    questions: (data.questions ?? []).map((q, idx) => ({
      ...q,
      id: `q_${Date.now()}_${idx + 1}`,
      number: q.number || idx + 1,
      maxMarks: Math.max(0.5, Number(q.maxMarks) || 2),
    })),
  };
}

export async function requestSubjectiveEvaluation(params: {
  assignmentTitle: string;
  questionPrompt: string;
  expectedAnswer: string;
  markingCriteria?: string;
  partialMarkRules?: string;
  studentAnswer: string;
  maxMarks: number;
}): Promise<{
  awardedMarks: number;
  maxMarks: number;
  feedback: string;
  missingPoints: string[];
  confidence: number;
  needsReview: boolean;
}> {
  return postJson('/api/ai/evaluate', params, 26000, { cacheable: true });
}

/**
 * AI Important Questions (TN pattern: 1/2/5/16 marks) for a YouTube lesson.
 * Throws AiServiceError (e.g. code NO_API_KEY, status 503) when Gemini is not
 * configured — callers should fall back to buildLocalImportantQA from
 * src/utils/importantQA.ts in that case.
 */
export async function generateImportantQA(params: {
  title: string;
  subject?: string;
  language: LanguageOption;
  transcriptText: string;
  /** Regenerate button only: bypass the client cache for a fresh set. */
  forceRegenerate?: boolean;
}): Promise<ImportantQASet> {
  return postJson<ImportantQASet>(
    '/api/ai/important-qa',
    {
      title: params.title,
      ...(params.subject ? { subject: params.subject } : {}),
      language: params.language,
      transcriptText: params.transcriptText.slice(0, 34000),
    },
    60000,
    // Identical in-flight requests are deduped and results cached per
    // title+language+transcript; only an explicit Regenerate bypasses it.
    { cacheable: !params.forceRegenerate }
  );
}


export interface PaperEvaluationItem {
  number: number; question: string; studentAnswer: string;
  awardedMarks: number; maxMarks: number; feedback: string;
  missingPoints: string[]; improvement: string;
}
export async function requestPaperEvaluation(params: {
  title: string; questionText: string; answerText: string; totalMarks: number;
}): Promise<{ items: PaperEvaluationItem[]; totalAwarded: number; totalMax: number; overallFeedback: string; source: string }> {
  return postJson('/api/ai/evaluate-paper', params, 50000, { cacheable: true });
}
