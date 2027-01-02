import { classifyPublicVideoProbes, type PublicVideoProbe, type PublicVideoStatus } from '../src/utils/youtubeFallback.js';

// --- YouTube Public Caption Transcript Helper (SSRF-safe) ---
export const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export function parseSafeYouTubeId(input: string): string | null {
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

export function decodeHtmlEntities(str: string): string {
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

export interface YouTubePublicMeta {
  title?: string;
  author?: string;
  thumbnailUrl?: string;
  /**
   * 'public' = oEmbed/noembed returned a title; 'unavailable' = BOTH
   * probes 404 (private/deleted OR region-blocked from this egress —
   * Vel's kTDj0_pNCII does this while control videos return titles, so
   * it is advisory only, never a hard gate); 'unknown' = ambiguous
   * (401 embedding-disabled vs private, 5xx, network).
   */
  publicStatus: PublicVideoStatus;
}

export async function probeOEmbedLike(
  url: string,
  signal: AbortSignal
): Promise<{ meta: { title?: string; author?: string; thumbnailUrl?: string }; probe: PublicVideoProbe }> {
  try {
    const r = await fetch(url, { signal });
    const json = (await r.json().catch(() => null)) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
      error?: string;
    } | null;
    const title = typeof json?.title === 'string' && json.title.trim() ? json.title.trim() : undefined;
    return {
      meta: {
        title,
        author: typeof json?.author_name === 'string' ? json.author_name.trim() : undefined,
        thumbnailUrl: typeof json?.thumbnail_url === 'string' ? json.thumbnail_url : undefined,
      },
      probe: {
        status: r.status,
        hasTitle: Boolean(title),
        error: typeof json?.error === 'string' ? json.error : undefined,
      },
    };
  } catch {
    return { meta: {}, probe: {} };
  }
}

/**
 * Check whether a video is public via YouTube oEmbed AND noembed (in
 * parallel, short timeout, settled answers cached 30 min). Advisory
 * signal for the Gemini video-notes fallback + title/author metadata:
 * caption strategies misclassify captions-disabled public videos as
 * VIDEO_UNAVAILABLE, and both probes 404 for region-blocked videos
 * from datacenter egress, so neither may hard-stop the fallback.
 * Gemini (Google-side access) is the final arbiter; its failure on a
 * probe-unavailable video is negative-cached to protect quota.
 */
export async function fetchYouTubePublicMeta(videoId: string, deps: { getTimedCache: <T>(map: Map<string,{data:unknown;expiresAt:number}>,key:string)=>T|null; setTimedCache:(map:Map<string,{data:unknown;expiresAt:number}>,key:string,data:unknown,ttl:number,max?:number)=>void; transcriptCache: Map<string,{data:unknown;expiresAt:number}>; ttlMs:number }): Promise<YouTubePublicMeta> {
  const cacheKey = `ytmeta:${videoId}`;
  const cached = deps.getTimedCache<YouTubePublicMeta>(deps.transcriptCache, cacheKey);
  if (cached) return cached;
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const [oembed, noembed] = await Promise.all([
    probeOEmbedLike(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      AbortSignal.timeout(5000)
    ),
    probeOEmbedLike(
      `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`,
      AbortSignal.timeout(5000)
    ),
  ]);
  const meta: YouTubePublicMeta = {
    title: oembed.meta.title || noembed.meta.title,
    author: oembed.meta.author || noembed.meta.author,
    thumbnailUrl: oembed.meta.thumbnailUrl || noembed.meta.thumbnailUrl,
    publicStatus: classifyPublicVideoProbes(oembed.probe, noembed.probe),
  };
  // Cache only settled answers; 'unknown' may be a transient probe
  // failure and should be re-checked on the next Process click.
  if (meta.publicStatus !== 'unknown') {
    deps.setTimedCache(deps.transcriptCache, cacheKey, meta, deps.ttlMs, 100);
  }
  return meta;
}

export function detectServerSpokenLanguage(text: string, hintCode?: string): {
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

export function parseTimestampedTextToSegments(rawText: string): Array<{ startSec: number; durationSec: number; text: string; speaker?: string }> {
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

export function extractJsonArrayAfterKey(source: string, keyLiteral: string): unknown[] | null {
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

export function isAllowedGoogleVideoUrl(rawUrl: string): URL | null {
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

export interface DirectAudioCandidate {
  url: string;
  mimeType: string;
  contentLength: number;
}

/**
 * Inspects public player adaptiveFormats ONLY for direct, unencrypted HTTPS audio URLs
 * without bypassing signatureCipher, n-param obfuscation, or DRM.
 */
export function extractDirectPublicAudioStream(html: string): DirectAudioCandidate | null {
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

export async function fetchBoundedAudioBuffer(url: string, signal: AbortSignal, maxBytes = 16 * 1024 * 1024): Promise<Buffer | null> {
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

export async function transcribeAudioBufferWithGemini(
  audioBase64: string,
  mimeType: string,
  deps: { audioAi: any; withTimeout: <T>(p: Promise<T>, ms?: number)=>Promise<T>; noSdkRetry: any }
): Promise<Array<{ startSec: number; durationSec: number; text: string; speaker?: string }> | null> {
  if (!deps.audioAi) return null;
  const interaction = await deps.withTimeout(
    deps.audioAi.interactions.create(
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
      deps.noSdkRetry
    ),
    60000
  );
  const rawTranscript = ((interaction as any).output_text ?? '').trim();
  if (!rawTranscript) return null;
  const segs = parseTimestampedTextToSegments(rawTranscript);
  return segs.length > 0 ? segs : null;
}

export function extractGoogleSearchReferences(interaction: unknown): Array<{ title: string; url: string }> {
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

export function parseTaggedAnswerBlocks(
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

export function resolveYouTubeLanguageRule(language: 'english' | 'tamil' | 'simple_english', languageLabel?: string): string {
  if (language === 'tamil') {
    return 'Write EVERYTHING strictly in simple, clear Tamil (தமிழ்) matching a Tamil-medium student. Keep universal symbols/acronyms in parentheses only if helpful.';
  }
  if (languageLabel && languageLabel !== 'English' && languageLabel !== 'Tamil (தமிழ்)') {
    return `Write EVERYTHING strictly in ${languageLabel} (the original language of the transcript) using clear, easy student-friendly wording.`;
  }
  return 'Write EVERYTHING strictly in clear, simple English that students can read effortlessly.';
}

