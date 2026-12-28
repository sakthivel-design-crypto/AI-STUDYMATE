import type { DocumentChunk, LanguageOption, SummaryMode } from '../types';

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export function chunkPages(
  pages: ExtractedPage[],
  targetChars = 1400,
  overlapChars = 150
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let buffer = '';
  let pageStart = pages[0]?.pageNumber ?? 1;
  let pageEnd = pageStart;
  let index = 0;

  const flush = () => {
    const cleaned = buffer.trim();
    if (!cleaned) return;
    chunks.push({
      id: `chunk_${index}`,
      index,
      pageStart,
      pageEnd,
      text: cleaned,
    });
    index += 1;
    const tail = cleaned.slice(Math.max(0, cleaned.length - overlapChars));
    buffer = tail;
    pageStart = pageEnd;
  };

  for (const page of pages) {
    const text = page.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (!buffer) {
      pageStart = page.pageNumber;
    }
    pageEnd = page.pageNumber;

    if (buffer.length + text.length + 1 <= targetChars) {
      buffer = buffer ? `${buffer}\n${text}` : text;
    } else {
      const sentences = text.split(/(?<=[.!?])\s+/);
      for (const sentence of sentences) {
        if (buffer.length + sentence.length + 1 > targetChars && buffer.length >= 250) {
          flush();
          pageStart = page.pageNumber;
          pageEnd = page.pageNumber;
        }
        buffer = buffer ? `${buffer} ${sentence}` : sentence;
        pageEnd = page.pageNumber;
      }
    }
  }
  flush();
  return chunks;
}

export function tokenizeForSearch(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

export function rankChunksForQuery(
  chunks: DocumentChunk[],
  query: string,
  topK = 4,
  queryEmbedding?: number[]
): DocumentChunk[] {
  if (chunks.length <= topK) return chunks;
  const queryTokens = tokenizeForSearch(query);
  const scored = chunks.map((chunk) => {
    const chunkTokens = tokenizeForSearch(chunk.text);
    const freq = new Map<string, number>();
    for (const t of chunkTokens) {
      freq.set(t, (freq.get(t) ?? 0) + 1);
    }
    let lexical = 0;
    for (const qt of queryTokens) {
      const count = freq.get(qt) ?? 0;
      if (count > 0) lexical += 1 + Math.log(1 + count);
    }
    const lowerText = chunk.text.toLowerCase();
    const phrase = query.trim().toLowerCase();
    if (phrase.length >= 4 && lowerText.includes(phrase)) {
      lexical += 3.5;
    }
    const semantic =
      queryEmbedding && chunk.embedding && chunk.embedding.length === queryEmbedding.length
        ? cosineSimilarity(queryEmbedding, chunk.embedding) * 6
        : 0;
    return { chunk, score: lexical + semantic };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map((s) => s.chunk);
}

export function detectScannedDocument(pages: ExtractedPage[]): boolean {
  if (!pages.length) return true;
  const totalChars = pages.reduce((sum, p) => sum + p.text.replace(/\s+/g, '').length, 0);
  const avgChars = totalChars / pages.length;
  return avgChars < 45;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function computeContentHash(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const bytes = new Uint8Array(buffer);
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i += Math.max(1, Math.floor(bytes.length / 4096))) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16)}_${bytes.length}`;
}

/**
 * Pure extractive fallback summary built strictly from uploaded document text
 * when Gemini AI quota is exhausted or offline. Never invents facts.
 */
export function buildLocalExtractiveSummary(
  fileName: string,
  chunks: DocumentChunk[],
  mode: SummaryMode,
  language: LanguageOption
): string {
  const sentences: Array<{ page: number; text: string }> = [];
  for (const chunk of chunks) {
    const parts = chunk.text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length >= 25);
    for (const s of parts) {
      sentences.push({ page: chunk.pageStart, text: s });
    }
  }
  const prefix =
    language === 'tamil'
      ? `குறிப்பு: AI ஒதுக்கீடு கிடைக்காததால், "${fileName}" ஆவணத்திலிருந்து நேரடியாக எடுக்கப்பட்ட முக்கிய வாக்கியங்கள் கீழே கொடுக்கப்பட்டுள்ளன.\n\n`
      : `Note: Offline extractive summary built directly from "${fileName}" (no generated content added).\n\n`;

  if (!sentences.length) {
    return `${prefix}No readable sentences were extracted from this document yet.`;
  }

  if (mode === 'definitions') {
    const defs = sentences.filter((s) => /\b(is defined as|refers to|is the process of|means|is a)\b/i.test(s.text));
    const list = (defs.length ? defs : sentences).slice(0, 8);
    return `${prefix}Key Extracted Statements:\n${list.map((d) => `- ${d.text} (p. ${d.page})`).join('\n')}`;
  }
  if (mode === 'formulas') {
    const formulas = sentences.filter((s) => /[=+\-*/^∑∫√]/.test(s.text));
    if (!formulas.length) {
      return `${prefix}No explicit formulas or equations were detected in the extracted text.`;
    }
    return `${prefix}Detected Equations & Rules:\n${formulas.slice(0, 10).map((f) => `- ${f.text} (p. ${f.page})`).join('\n')}`;
  }
  if (mode === 'chapter' || mode === 'topic') {
    return `${prefix}${chunks
      .slice(0, 8)
      .map((c, idx) => `Section ${idx + 1} (p. ${c.pageStart}${c.pageEnd > c.pageStart ? `-${c.pageEnd}` : ''})\n${c.text.slice(0, 320).trim()}…`)
      .join('\n\n')}`;
  }
  const limit = mode === 'quick' ? 5 : mode === 'short' ? 6 : mode === 'conclusion' ? 4 : 10;
  const pick =
    mode === 'conclusion'
      ? sentences.slice(-limit)
      : sentences.slice(0, limit);
  return `${prefix}${pick.map((s, i) => `${mode === 'points' ? `${i + 1}.` : '-'} ${s.text} (p. ${s.page})`).join('\n')}`;
}
