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
  // v15: clean, useful local summary — strip PDF header/footer/meta lines
  // (sample-file banners, "Page 1 of 3", Subject/Class/Chapter lines),
  // dedupe overlapping chunk sentences, rank by keyword frequency.
  const META = /(sample (test )?file|ai studymate|page \d+ of \d+|subject\s*:|class\s*:\s*\d|chapter\s*:|study notes\b.*\|)/i;
  const seen = new Set<string>();
  const sentences: Array<{ page: number; text: string }> = [];
  for (const chunk of chunks) {
    const cleaned = chunk.text
      .replace(/\|/g, '. ')
      .replace(/\s+/g, ' ');
    const parts = cleaned.split(/(?<=[.!?])\s+/).map((x) => x.trim());
    for (const raw of parts) {
      const text = raw.replace(/^[-•*\d.)\s]+/, '').trim();
      if (text.length < 35 || text.length > 340) continue;
      if (META.test(text)) continue;
      if (!/[a-zA-Z\u0B80-\u0BFF]{3}/.test(text)) continue;
      const key = text.toLowerCase().slice(0, 90);
      if (seen.has(key)) continue;
      seen.add(key);
      sentences.push({ page: chunk.pageStart, text });
    }
  }
  const title = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
  const prefix =
    language === 'tamil'
      ? `## ${title}\n\n_உள்ளூர் சுருக்கம் (AI limit mudinjiduchu — ஆவணத்திலிருந்து நேரடியாக எடுக்கப்பட்ட முக்கிய கருத்துகள்)._\n\n`
      : `## ${title}\n\n_Local summary (AI limit reached — key points taken directly from your document, nothing invented)._\n\n`;

  if (!sentences.length) {
    return `${prefix}No readable sentences were extracted from this document yet. Try a text-based PDF (not a scanned image).`;
  }

  // Rank: keyword frequency + definition bonus, keep document order in output.
  const freq = new Map<string, number>();
  for (const snt of sentences) for (const w of tokenizeForSearch(snt.text)) freq.set(w, (freq.get(w) ?? 0) + 1);
  const score = (t: string) =>
    tokenizeForSearch(t).reduce((sum, w) => sum + Math.min(freq.get(w) ?? 0, 4), 0) +
    (/\b(is defined as|refers to|is the process of|means|is called)\b/i.test(t) ? 12 : 0);
  const ranked = sentences
    .map((snt, i) => ({ ...snt, i, sc: score(snt.text) }))
    .sort((a, b) => b.sc - a.sc);

  const bullet = (snt: { page: number; text: string }) => `- ${snt.text} (p. ${snt.page})`;

  if (mode === 'definitions') {
    const defs = ranked.filter((snt) => /\b(is defined as|refers to|is the process of|means|is called|is a|are)\b/i.test(snt.text));
    const list = (defs.length ? defs : ranked).slice(0, 8).sort((a, b) => a.i - b.i);
    return `${prefix}### Key Definitions & Statements\n\n${list.map(bullet).join('\n')}`;
  }
  if (mode === 'formulas') {
    const formulas = sentences.filter((snt) => /[=+\-*/^∑∫√]|\b(law|equation|formula)\b/i.test(snt.text));
    if (!formulas.length) return `${prefix}No explicit formulas or equations were detected in the extracted text.`;
    return `${prefix}### Formulas, Laws & Rules\n\n${formulas.slice(0, 10).map(bullet).join('\n')}`;
  }
  if (mode === 'chapter' || mode === 'topic') {
    const byPage = new Map<number, typeof sentences>();
    for (const snt of sentences) byPage.set(snt.page, [...(byPage.get(snt.page) ?? []), snt]);
    const sections = [...byPage.entries()].slice(0, 8).map(([page, list]) => {
      const top = [...list].sort((a, b) => score(b.text) - score(a.text)).slice(0, 3);
      return `### Page ${page}\n\n${top.map(bullet).join('\n')}`;
    });
    return `${prefix}${sections.join('\n\n')}`;
  }
  const limit = mode === 'quick' ? 6 : mode === 'short' ? 7 : mode === 'conclusion' ? 4 : 10;
  const pick = (mode === 'conclusion' ? ranked.slice(-limit) : ranked.slice(0, limit)).sort((a, b) => a.i - b.i);
  const heading =
    mode === 'exam' || mode === 'revision' ? '### Exam Revision Points'
    : mode === 'conclusion' ? '### Conclusion Points'
    : mode === 'points' ? '### Important Points'
    : '### Key Points';
  const body = pick.map((snt, i) => (mode === 'points' ? `${i + 1}. ${snt.text} (p. ${snt.page})` : bullet(snt))).join('\n');
  const tail = mode === 'exam' || mode === 'revision'
    ? '\n\n**Self-check:** Explain each point above in your own words without looking.'
    : '';
  return `${prefix}${heading}\n\n${body}${tail}`;
}
