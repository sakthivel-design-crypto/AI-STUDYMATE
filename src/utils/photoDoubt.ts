/**
 * Pure Photo Doubt Solver helpers (AI StudyMate v8, piece C).
 *
 * Endpoint shapes used by the component (verified in server.ts):
 *   POST /api/ai/ocr   { pageNumber, mimeType: 'image/png'|'image/jpeg'|'image/webp',
 *                        imageBase64 (100..12_000_000 chars, no data: prefix) }
 *                      -> { pageNumber, text }   | { code, message }
 *   POST /api/ai/tutor { question (<=2500 chars), mode, language, hintsFirst, history }
 *                      -> { answer, citations, followUps, source } | { code, message }
 * Client wrappers already exist in src/services/aiClient.ts
 * (requestOcrForPage / requestTutorReply) — the component uses those.
 */

export type OcrMimeType = 'image/png' | 'image/jpeg' | 'image/webp';

/** Raw file cap before downscaling; the component re-encodes to JPEG. */
export const PHOTO_MAX_FILE_BYTES = 15 * 1024 * 1024;
/** Tutor endpoint caps `question` at 2500 chars (tutorReqSchema). */
export const TUTOR_QUESTION_MAX_CHARS = 2500;

const SUPPORTED_TYPES: Record<string, OcrMimeType> = {
  'image/png': 'image/png',
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/webp': 'image/webp',
};

/** OCR mime for a file type, or null when the endpoint cannot accept it. */
export function ocrMimeForType(fileType: string): OcrMimeType | null {
  return SUPPORTED_TYPES[(fileType || '').toLowerCase()] ?? null;
}

/**
 * Validate a picked/captured file. Returns a student-friendly error
 * message, or null when the file is usable. HEIC/HEIF (iPhone default)
 * gets a specific hint because the OCR endpoint only takes png/jpeg/webp.
 */
export function validatePhotoFile(file: { type: string; size: number; name?: string }): string | null {
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (type.includes('heic') || type.includes('heif') || name.endsWith('.heic') || name.endsWith('.heif')) {
    return 'This photo is in HEIC format, which the solver cannot read yet. Please take a screenshot of the question, or change your camera format to "Most Compatible" (JPEG) and try again.';
  }
  if (!type.startsWith('image/')) {
    return 'Please choose an image of your question (photo or screenshot).';
  }
  if (!ocrMimeForType(type)) {
    return 'That image format is not supported. Please use a JPG, PNG or WebP photo.';
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return 'That image looks empty. Please pick the photo again.';
  }
  if (file.size > PHOTO_MAX_FILE_BYTES) {
    return 'That photo is very large (over 15 MB). Please crop it to just the question and try again.';
  }
  return null;
}

/** Strip a `data:image/...;base64,` prefix — the OCR endpoint wants raw base64. */
export function stripDataUrlPrefix(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  return dataUrl.startsWith('data:') && comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

/** Normalise OCR output: trim, collapse 3+ blank lines, drop stray fences. */
export function cleanExtractedText(raw: string): string {
  return (raw ?? '')
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/\s*```$/, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** OCR text is worth solving only if it carries some real content. */
export function isUsableExtractedText(text: string): boolean {
  const cleaned = cleanExtractedText(text);
  return cleaned.length >= 4 && /[\p{L}\p{N}]/u.test(cleaned);
}

const TUTOR_PREFIX =
  'Solve this question from my photo step by step, explaining each step simply, and end with the final answer:\n\n';

/**
 * Build the tutor question from OCR text, respecting the endpoint's
 * 2500-char cap. Long OCR (a full page) is truncated at a line boundary
 * when possible so the question is not cut mid-formula.
 */
export function buildTutorQuestion(extractedText: string): string {
  const cleaned = cleanExtractedText(extractedText);
  const budget = TUTOR_QUESTION_MAX_CHARS - TUTOR_PREFIX.length;
  if (cleaned.length <= budget) return TUTOR_PREFIX + cleaned;
  const slice = cleaned.slice(0, budget - 1);
  const lastBreak = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf('. '));
  const body = (lastBreak > budget * 0.5 ? slice.slice(0, lastBreak + 1) : slice).trimEnd();
  return `${TUTOR_PREFIX}${body}…`;
}

/** Plain-text version of a Markdown answer for speechSynthesis / copy. */
export function stripMarkdownForSpeech(markdown: string): string {
  return (markdown ?? '')
    .replace(/\n[ \t]*(?:FOLLOW[_ ]?UPS?|Follow-up questions?)[ \t]*:[\s\S]*$/i, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\$\$?([^$]*)\$\$?/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Map an AI endpoint error ({ code, message } / AiServiceError) to a
 * student-friendly message. Unknown errors keep the server message.
 */
export function friendlyAiError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  const message =
    err instanceof Error ? err.message : err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message ?? '')
      : '';
  switch (code) {
    case 'NO_API_KEY':
    case 'AUTH_ERROR':
      return 'Live AI is not configured on the server right now, so the photo cannot be solved yet. Please try again later.';
    case 'QUOTA_EXHAUSTED':
      return 'AI limit innaiku mudinjiduchu (quota). Photo solver ku AI thevai — reset approx India time ~1:30 PM, apram Retry pannunga. Matha sections local mode la test pannalam.';
    case 'TIMEOUT':
      return 'The AI took too long to answer. Check your connection and tap Retry — your photo is still here.';
    case 'OFFLINE':
      return 'You appear to be offline. Reconnect and tap Retry — your photo is still here.';
    case 'EMPTY_OUTPUT':
      return 'The AI could not read an answer from this photo. Try a clearer, closer photo of just the question, then tap Retry.';
    case 'INVALID_INPUT':
      return 'The photo could not be processed. Please pick a JPG/PNG photo of the question and try again.';
    case 'CANCELLED':
      return 'Request cancelled.';
    default:
      return message.trim() || 'Something went wrong while solving. Please tap Retry.';
  }
}
