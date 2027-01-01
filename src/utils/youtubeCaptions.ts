/**
 * Pure YouTube caption helpers shared by the server transcript extractor
 * (server/youtubeTranscript.ts) and unit tests. No DOM / network access here.
 *
 * Segment shape matches TranscriptSegment in src/types.ts:
 * { startSec, durationSec, text, speaker? }
 */

export interface CaptionSegment {
  startSec: number;
  durationSec: number;
  text: string;
  speaker?: string;
}

export interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  /** 'asr' for auto-generated captions; undefined for manual tracks. */
  kind?: string;
  name?: string;
  isTranslatable?: boolean;
}

export type PreferredCaptionLang = 'auto' | 'en' | 'ta' | 'hi';

export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => safeCodePoint(parseInt(dec, 10)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeCodePoint(n: number): string {
  try {
    return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  } catch {
    return '';
  }
}

function baseLang(code: string): string {
  return (code || '').toLowerCase().split('-')[0];
}

/**
 * Rank caption tracks for a preferred language.
 * Order: preferred language first (manual before ASR), then the order
 * YouTube returned the tracks in (original spoken track is normally first),
 * with en/ta/hi as tie-breakers only when no preference was given... in
 * practice: auto keeps YouTube's own order except manual beats ASR for the
 * same language. A preferred language that is missing never blocks the
 * fallback to whatever track exists.
 */
export function rankCaptionTracks(
  tracks: CaptionTrack[],
  preferredLang: PreferredCaptionLang | string = 'auto'
): CaptionTrack[] {
  const usable = tracks.filter((t) => t && typeof t.baseUrl === 'string' && t.baseUrl.length > 0);
  const pref = baseLang(preferredLang || 'auto');
  return usable
    .map((track, index) => ({ track, index }))
    .sort((a, b) => {
      const score = (t: CaptionTrack) => {
        let s = 0;
        if (pref && pref !== 'auto') {
          if (baseLang(t.languageCode) === pref) s -= 100;
        }
        // Manual captions are more accurate than ASR for the same language.
        if (t.kind !== 'asr') s -= 10;
        return s;
      };
      const diff = score(a.track) - score(b.track);
      return diff !== 0 ? diff : a.index - b.index;
    })
    .map((x) => x.track);
}

export function selectCaptionTrack(
  tracks: CaptionTrack[],
  preferredLang: PreferredCaptionLang | string = 'auto'
): CaptionTrack | null {
  return rankCaptionTracks(tracks, preferredLang)[0] ?? null;
}

function withSpeaker(text: string): { text: string; speaker?: string } {
  const cleaned = decodeHtmlEntities(text);
  const m = cleaned.match(/^(?:>>\s*)?([A-Z][A-Za-z0-9 .]{1,26}):\s+(.+)$/);
  return m ? { speaker: m[1].trim(), text: m[2].trim() } : { text: cleaned };
}

/** Parse YouTube timedtext `fmt=json3` payloads ({ events: [{ tStartMs, dDurationMs, segs: [{ utf8 }] }] }). */
export function parseJson3Captions(raw: string): CaptionSegment[] {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  const events = (data as { events?: unknown })?.events;
  if (!Array.isArray(events)) return [];
  const segments: CaptionSegment[] = [];
  for (const ev of events) {
    const e = ev as { tStartMs?: number; dDurationMs?: number; segs?: Array<{ utf8?: string }>; aAppend?: number };
    if (!Array.isArray(e.segs)) continue;
    const text = e.segs.map((s) => s?.utf8 ?? '').join('');
    if (!text.trim() || text.trim() === '\n') continue;
    const parsed = withSpeaker(text);
    if (!parsed.text) continue;
    segments.push({
      startSec: Math.max(0, (Number(e.tStartMs) || 0) / 1000),
      durationSec: Math.max(0.5, (Number(e.dDurationMs) || 4000) / 1000),
      ...parsed,
    });
  }
  return normalizeSegments(segments);
}

/** Parse srv3 XML (`<p t="ms" d="ms"><s>word</s>…</p>`) and classic timedtext XML (`<text start="s" dur="s">`). */
export function parseSrv3Captions(raw: string): CaptionSegment[] {
  const segments: CaptionSegment[] = [];
  const pRe = /<p\s+[^>]*\bt="(\d+)"[^>]*\bd="(\d+)"[^>]*>([\s\S]*?)<\/p>/g;
  let m: RegExpExecArray | null;
  while ((m = pRe.exec(raw)) !== null) {
    const inner = m[3];
    const words = [...inner.matchAll(/<s[^>]*>([^<]*)<\/s>/g)].map((x) => x[1]);
    const parsed = withSpeaker(words.length > 0 ? words.join('') : inner);
    if (!parsed.text) continue;
    segments.push({
      startSec: Number(m[1]) / 1000,
      durationSec: Math.max(0.5, Number(m[2]) / 1000),
      ...parsed,
    });
  }
  if (segments.length > 0) return normalizeSegments(segments);

  const textRe = /<text\s+[^>]*\bstart="([\d.]+)"[^>]*\bdur="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g;
  while ((m = textRe.exec(raw)) !== null) {
    const parsed = withSpeaker(m[3]);
    if (!parsed.text) continue;
    segments.push({
      startSec: Number(m[1]) || 0,
      durationSec: Math.max(0.5, Number(m[2]) || 4),
      ...parsed,
    });
  }
  return normalizeSegments(segments);
}

/** Parse the legacy `/api/timedtext?type=list` XML track list. */
export function parseTimedtextTrackList(raw: string, videoId: string): CaptionTrack[] {
  const tracks: CaptionTrack[] = [];
  for (const m of raw.matchAll(/<track\s+([^>]+?)\/>/g)) {
    const attrs = m[1];
    const get = (name: string) => attrs.match(new RegExp(`${name}="([^"]*)"`))?.[1];
    const lang = get('lang_code');
    if (!lang) continue;
    const kind = get('kind');
    const params = new URLSearchParams({ v: videoId, lang, fmt: 'json3' });
    if (kind) params.set('kind', kind);
    tracks.push({
      baseUrl: `https://www.youtube.com/api/timedtext?${params.toString()}`,
      languageCode: lang,
      ...(kind ? { kind } : {}),
      name: get('name') || undefined,
    });
  }
  return tracks;
}

/**
 * youtube-transcript package items use milliseconds for srv3 tracks and
 * seconds for classic tracks, with no unit flag. Decide once per transcript
 * from the largest offset instead of per item (a 500ms offset must not
 * become 500 seconds).
 */
export function normalizePackageItems(
  items: Array<{ text: string; offset: number; duration: number }>
): CaptionSegment[] {
  if (items.length === 0) return [];
  const maxOffset = Math.max(...items.map((i) => Number(i.offset) || 0));
  const maxDuration = Math.max(...items.map((i) => Number(i.duration) || 0));
  // A >3h video in seconds is possible but rare; srv3 offsets for anything
  // longer than ~20s already exceed 20000. Durations >120 can only be ms.
  const isMs = maxOffset > 20000 || maxDuration > 120;
  const div = isMs ? 1000 : 1;
  return normalizeSegments(
    items.map((item) => ({
      startSec: Math.max(0, (Number(item.offset) || 0) / div),
      durationSec: Math.max(0.5, (Number(item.duration) || 4 * div) / div),
      ...withSpeaker(item.text || ''),
    }))
  );
}

/**
 * Sort, drop empties, dedupe rolling-ASR repeats, and merge very short
 * fragments so long lectures stay a manageable segment count without
 * losing any spoken text.
 */
export function normalizeSegments(input: CaptionSegment[]): CaptionSegment[] {
  const cleaned = input
    .filter((s) => s && s.text && s.text.trim().length > 0)
    .map((s) => ({
      startSec: Math.max(0, Number(s.startSec) || 0),
      durationSec: Math.max(0.5, Number(s.durationSec) || 4),
      text: s.text.replace(/\s+/g, ' ').trim(),
      ...(s.speaker ? { speaker: s.speaker } : {}),
    }))
    .sort((a, b) => a.startSec - b.startSec);

  const deduped: CaptionSegment[] = [];
  for (const seg of cleaned) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.text === seg.text && Math.abs(prev.startSec - seg.startSec) < 1.5) continue;
    deduped.push(seg);
  }

  // Merge fragments only when there are many of them (long ASR lectures).
  // Escalate the merge window until the count is manageable, so even a
  // 30-hour course keeps full coverage instead of being truncated.
  if (deduped.length <= 900) return deduped;
  let merged = deduped;
  for (const [maxDur, maxChars] of [
    [14, 240],
    [30, 480],
    [60, 900],
    [120, 1600],
  ] as const) {
    if (merged.length <= 800) break;
    const next: CaptionSegment[] = [];
    for (const seg of merged) {
      const prev = next[next.length - 1];
      const prevEnd = prev ? prev.startSec + prev.durationSec : 0;
      if (
        prev &&
        !seg.speaker &&
        !prev.speaker &&
        seg.startSec - prevEnd < 2.5 &&
        seg.startSec + seg.durationSec - prev.startSec <= maxDur &&
        prev.text.length + seg.text.length <= maxChars
      ) {
        prev.text = `${prev.text} ${seg.text}`;
        prev.durationSec = Math.max(prev.durationSec, seg.startSec + seg.durationSec - prev.startSec);
      } else {
        next.push({ ...seg });
      }
    }
    merged = next;
  }
  return merged;
}

export interface WatchPageInfo {
  captionTracks: CaptionTrack[];
  playabilityStatus?: string;
  playabilityReason?: string;
  title?: string;
  author?: string;
  durationSec?: number;
  isBotCheck: boolean;
}

/** Extract caption tracks + basic metadata from watch-page HTML (ytInitialPlayerResponse). */
export function extractWatchPageInfo(html: string): WatchPageInfo {
  const info: WatchPageInfo = {
    captionTracks: [],
    isBotCheck: html.includes('class="g-recaptcha"') || /Sign in to confirm you/.test(html),
  };
  const status = html.match(/"playabilityStatus":\{"status":"([^"]+)"(?:,"reason":"([^"]*)")?/);
  if (status) {
    info.playabilityStatus = status[1];
    if (status[2]) info.playabilityReason = decodeHtmlEntities(status[2]);
  }
  const tracksJson = extractJsonArrayAfterKey(html, '"captionTracks":');
  if (Array.isArray(tracksJson)) {
    info.captionTracks = tracksJson
      .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === 'object')
      .map((t) => ({
        baseUrl: typeof t.baseUrl === 'string' ? t.baseUrl : '',
        languageCode: typeof t.languageCode === 'string' ? t.languageCode : '',
        ...(typeof t.kind === 'string' ? { kind: t.kind } : {}),
        name:
          (t.name as { simpleText?: string } | undefined)?.simpleText ||
          (Array.isArray((t.name as { runs?: Array<{ text?: string }> } | undefined)?.runs)
            ? (t.name as { runs: Array<{ text?: string }> }).runs.map((r) => r.text || '').join('')
            : undefined),
        isTranslatable: t.isTranslatable === true,
      }))
      .filter((t) => t.baseUrl && t.languageCode);
  }
  const title = html.match(/"videoDetails":\{[^}]*?"title":"((?:\\.|[^"\\])*)"/);
  if (title) info.title = decodeHtmlEntities(unescapeJsonString(title[1]));
  const author = html.match(/"videoDetails":\{[\s\S]{0,2000}?"author":"((?:\\.|[^"\\])*)"/);
  if (author) info.author = decodeHtmlEntities(unescapeJsonString(author[1]));
  const length = html.match(/"lengthSeconds":"(\d+)"/);
  if (length) info.durationSec = Number(length[1]) || undefined;
  return info;
}

function unescapeJsonString(s: string): string {
  try {
    return JSON.parse(`"${s}"`) as string;
  } catch {
    return s;
  }
}

/** Balanced-bracket extraction of a JSON array following a key literal. */
export function extractJsonArrayAfterKey(source: string, keyLiteral: string): unknown[] | null {
  const keyIdx = source.indexOf(keyLiteral);
  if (keyIdx === -1) return null;
  const start = source.indexOf('[', keyIdx + keyLiteral.length);
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length && i < start + 400000; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(source.slice(start, i + 1));
          return Array.isArray(parsed) ? parsed : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}
