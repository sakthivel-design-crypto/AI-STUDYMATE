import type {
  AnswerStyle,
  Citation,
  DifficultyLevel,
  DocumentChunk,
  LanguageOption,
  QuestionType,
  QuizQuestion,
  SummaryMode,
} from '../types';

export class AiServiceError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = 'UNAVAILABLE', status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function postJson<T>(url: string, body: unknown, timeoutMs = 30000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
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
  }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiServiceError(
      payload?.message || 'AI request failed.',
      payload?.code || 'UNAVAILABLE',
      res.status
    );
  }
  return payload as T;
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
  return postJson('/api/ai/summarize', {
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
  });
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
