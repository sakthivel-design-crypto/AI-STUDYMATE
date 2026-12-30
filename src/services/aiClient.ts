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

export interface YouTubeFallbackMeta {
  videoId?: string;
  title?: string;
  author?: string;
  durationSec?: number;
  thumbnailUrl?: string;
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

// Client-side response cache & in-flight deduplication to avoid duplicate network calls
const clientCache = new Map<string, { data: unknown; expiresAt: number }>();
const clientInFlight = new Map<string, Promise<unknown>>();
const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;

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
        payload?.videoId || payload?.title || payload?.author || payload?.thumbnailUrl
          ? {
              videoId: typeof payload.videoId === 'string' ? payload.videoId : undefined,
              title: typeof payload.title === 'string' ? payload.title : undefined,
              author: typeof payload.author === 'string' ? payload.author : undefined,
              durationSec: typeof payload.durationSec === 'number' ? payload.durationSec : undefined,
              thumbnailUrl: typeof payload.thumbnailUrl === 'string' ? payload.thumbnailUrl : undefined,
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
      signal: params.signal,
    });
  } catch (err) {
    if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new AiServiceError('Request cancelled.', 'CANCELLED', 499);
    }
    throw new AiServiceError('Network unavailable. Showing local grounded notes.', 'OFFLINE', 0);
  }

  if (!res.ok || !res.body) {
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

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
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
  }>('/api/ai/quiz', params);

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
  });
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
  source: 'youtube_captions' | 'audio_transcription';
  detectedLanguage?: 'tamil' | 'english' | 'other';
  languageOption?: LanguageOption;
  languageCode?: string;
  languageLabel?: string;
}

export async function requestYouTubeTranscript(params: {
  url: string;
  preferredLang?: 'auto' | 'en' | 'ta';
}): Promise<YouTubeTranscriptResponse> {
  return postJson('/api/youtube/transcript', { preferredLang: 'auto', ...params }, 38000, { cacheable: true });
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
    { cacheable: false, signal: params.signal }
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

export async function requestTutorReply(params: {
  question: string;
  mode: TutorMode;
  language: LanguageOption;
  hintsFirst: boolean;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  documentName?: string;
  documentChunks?: DocumentChunk[];
}): Promise<{ answer: string; citations: Citation[]; followUps: string[] }> {
  return postJson('/api/ai/tutor', {
    question: params.question,
    mode: params.mode,
    language: params.language,
    hintsFirst: params.hintsFirst,
    history: params.history.slice(-10),
    ...(params.documentName ? { documentName: params.documentName } : {}),
    ...(params.documentChunks && params.documentChunks.length > 0
      ? {
          documentChunks: params.documentChunks.slice(0, 6).map((c) => ({
            pageStart: c.pageStart,
            pageEnd: c.pageEnd,
            text: c.text.slice(0, 6000),
          })),
        }
      : {}),
  });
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
  return postJson('/api/ai/evaluate', params, 26000);
}
