import type {
  AnswerMarksOption,
  FlowchartData,
  FlowchartType,
  GeneratedAnswerItem,
  GeneratedQuestionItem,
  LanguageOption,
  MindMapData,
  TranscriptSegment,
  YouTubeContentMode,
  YouTubeQuestionType,
} from '../types';

export const MARK_OPTIONS: ReadonlyArray<{ marks: AnswerMarksOption; label: string; hint: string }> = [
  { marks: 1, label: '1 Mark', hint: 'Direct definition / key fact' },
  { marks: 2, label: '2 Marks', hint: 'Definition + 2 concise points' },
  { marks: 5, label: '5 Marks', hint: 'Intro, points, example, summary' },
  { marks: 13, label: '13 Marks', hint: 'Headings, detail, diagram & pros/cons' },
  { marks: 16, label: '16 Marks', hint: 'Full exam essay with comparisons' },
];

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export interface YouTubeValidationResult {
  valid: boolean;
  videoId: string | null;
  kind?: 'watch' | 'short' | 'youtu.be' | 'embed' | 'live' | 'id';
  error?: string;
}

export interface DetectedLanguageInfo {
  languageOption: LanguageOption;
  detectedKey: 'tamil' | 'english' | 'other';
  languageCode: string;
  languageLabel: string;
}

/**
 * Safely parses a YouTube URL or bare 11-char video ID.
 * Rejects non-YouTube hosts to prevent SSRF or invalid fetches.
 */
export function extractYouTubeVideoId(input: string): string | null {
  return validateYouTubeUrl(input).videoId;
}

export function validateYouTubeUrl(input: string): YouTubeValidationResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      videoId: null,
      error: 'Please enter a YouTube video link (e.g., https://www.youtube.com/watch?v=..., https://youtu.be/..., or a Shorts link).',
    };
  }
  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return { valid: true, videoId: trimmed, kind: 'id' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
  } catch {
    return {
      valid: false,
      videoId: null,
      error: 'The link format looks invalid. Paste a complete YouTube URL like https://www.youtube.com/watch?v=...',
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let id: string | null = null;
  let kind: YouTubeValidationResult['kind'] = 'watch';

  if (host === 'youtu.be') {
    id = parsed.pathname.split('/').filter(Boolean)[0] || null;
    kind = 'youtu.be';
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      id = parsed.searchParams.get('v');
      kind = 'watch';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      id = parsed.pathname.split('/')[2] || null;
      kind = 'short';
    } else if (parsed.pathname.startsWith('/embed/')) {
      id = parsed.pathname.split('/')[2] || null;
      kind = 'embed';
    } else if (parsed.pathname.startsWith('/live/')) {
      id = parsed.pathname.split('/')[2] || null;
      kind = 'live';
    } else {
      return {
        valid: false,
        videoId: null,
        error: 'This YouTube URL is not a direct video link. Please open the specific video or Shorts URL and copy its link.',
      };
    }
  } else {
    return {
      valid: false,
      videoId: null,
      error: 'Only YouTube links (youtube.com, youtu.be, or YouTube Shorts) are supported here.',
    };
  }

  if (!id || !YOUTUBE_ID_REGEX.test(id)) {
    return {
      valid: false,
      videoId: null,
      error: 'Could not find a valid 11-character YouTube video ID in this URL.',
    };
  }

  return { valid: true, videoId: id, kind };
}

/**
 * Automatically identifies the spoken language from transcript text and optional track language code.
 */
export function detectSpokenLanguage(text: string, languageCodeHint?: string): DetectedLanguageInfo {
  const sample = text.slice(0, 8000);
  const tamilMatches = sample.match(/[\u0B80-\u0BFF]/g) || [];
  const devanagariMatches = sample.match(/[\u0900-\u097F]/g) || [];
  const teluguMatches = sample.match(/[\u0C00-\u0C7F]/g) || [];
  const malayalamMatches = sample.match(/[\u0D00-\u0D7F]/g) || [];
  const arabicMatches = sample.match(/[\u0600-\u06FF]/g) || [];
  const latinMatches = sample.match(/[A-Za-z]/g) || [];
  const code = (languageCodeHint || '').toLowerCase().split('-')[0];

  if (tamilMatches.length >= 12 || (tamilMatches.length >= 4 && tamilMatches.length >= latinMatches.length * 0.25) || (code === 'ta' && tamilMatches.length > 0)) {
    return {
      languageOption: 'tamil',
      detectedKey: 'tamil',
      languageCode: 'ta',
      languageLabel: 'Tamil (தமிழ்)',
    };
  }
  if (code === 'ta') {
    return {
      languageOption: 'tamil',
      detectedKey: 'tamil',
      languageCode: 'ta',
      languageLabel: 'Tamil (தமிழ்)',
    };
  }

  const nonLatinChecks: Array<{ count: number; code: string; label: string }> = [
    { count: devanagariMatches.length, code: 'hi', label: 'Hindi / Devanagari' },
    { count: teluguMatches.length, code: 'te', label: 'Telugu' },
    { count: malayalamMatches.length, code: 'ml', label: 'Malayalam' },
    { count: arabicMatches.length, code: 'ar', label: 'Arabic' },
  ];
  const dominantOther = nonLatinChecks.find((c) => c.count >= 15);
  if (dominantOther) {
    return {
      languageOption: 'english',
      detectedKey: 'other',
      languageCode: dominantOther.code,
      languageLabel: dominantOther.label,
    };
  }

  if (code && code !== 'en' && code !== 'auto') {
    const labelMap: Record<string, string> = {
      es: 'Spanish',
      fr: 'French',
      de: 'German',
      pt: 'Portuguese',
      hi: 'Hindi',
      te: 'Telugu',
      kn: 'Kannada',
      ml: 'Malayalam',
      ja: 'Japanese',
      ko: 'Korean',
      zh: 'Chinese',
    };
    return {
      languageOption: 'english',
      detectedKey: 'other',
      languageCode: code,
      languageLabel: labelMap[code] || code.toUpperCase(),
    };
  }

  return {
    languageOption: 'english',
    detectedKey: 'english',
    languageCode: 'en',
    languageLabel: 'English',
  };
}

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function buildYouTubeTimestampUrl(videoId: string, startSec: number): string {
  if (!YOUTUBE_ID_REGEX.test(videoId)) return 'https://www.youtube.com';
  const sec = Math.max(0, Math.floor(startSec));
  return `https://youtu.be/${videoId}?t=${sec}`;
}

export function buildYouTubeEmbedUrl(videoId: string, startSec?: number, autoplay = false): string {
  if (!YOUTUBE_ID_REGEX.test(videoId)) return '';
  const params = new URLSearchParams({ rel: '0', modestbranding: '1' });
  if (typeof startSec === 'number' && startSec > 0) {
    params.set('start', String(Math.floor(startSec)));
  }
  if (autoplay) params.set('autoplay', '1');
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

function parseCueSeconds(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

/**
 * Parses `.srt` and `.vtt` subtitle files verbatim without rewriting content.
 */
export function parseSrtOrVtt(rawText: string): TranscriptSegment[] {
  const normalized = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT.*$/im, '')
    .trim();

  if (!normalized) return [];
  const blocks = normalized.split(/\n{2,}/);
  const segments: TranscriptSegment[] = [];
  const arrowRe = /(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})/;

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const arrowIdx = lines.findIndex((l) => arrowRe.test(l));
    if (arrowIdx === -1) continue;
    const m = lines[arrowIdx].match(arrowRe);
    if (!m) continue;
    const startSec = parseCueSeconds(m[1]);
    const endSec = parseCueSeconds(m[2]);
    const textRaw = lines
      .slice(arrowIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!textRaw) continue;
    const spkMatch = textRaw.match(/^(?:>>\s*)?([A-Z][A-Za-z0-9 .]{1,26}):\s+(.+)$/);
    segments.push({
      startSec: Math.max(0, startSec),
      durationSec: Math.max(1, Math.round(endSec - startSec) || 4),
      ...(spkMatch ? { speaker: spkMatch[1].trim(), text: spkMatch[2].trim() } : { text: textRaw }),
    });
  }

  return segments;
}

/**
 * Parses raw transcript text into verbatim segments.
 * Understands `.srt`/`.vtt` cues, optional leading timestamps like `[01:23] text`, and speaker labels.
 */
export function parseManualTranscript(rawText: string): TranscriptSegment[] {
  if (/-->/.test(rawText) && /\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}/.test(rawText)) {
    const sub = parseSrtOrVtt(rawText);
    if (sub.length > 0) return sub;
  }

  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const segments: TranscriptSegment[] = [];
  const tsRegex = /^\[?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]?\s*[-–—]?\s*(.+)$/;
  let runningSec = 0;

  for (const line of lines) {
    const match = line.match(tsRegex);
    if (match) {
      const h = match[1] ? Number(match[1]) : 0;
      const m = Number(match[2]);
      const s = Number(match[3]);
      const startSec = h * 3600 + m * 60 + s;
      const rawContent = match[4].trim();
      const spkMatch = rawContent.match(/^([A-Z][A-Za-z0-9 .]{1,26}):\s+(.+)$/);
      if (rawContent) {
        segments.push({
          startSec,
          durationSec: 10,
          ...(spkMatch ? { speaker: spkMatch[1].trim(), text: spkMatch[2].trim() } : { text: rawContent }),
        });
        runningSec = startSec + 10;
      }
    } else {
      const spkMatch = line.match(/^([A-Z][A-Za-z0-9 .]{1,26}):\s+(.+)$/);
      segments.push({
        startSec: runningSec,
        durationSec: 12,
        ...(spkMatch ? { speaker: spkMatch[1].trim(), text: spkMatch[2].trim() } : { text: line }),
      });
      runningSec += 12;
    }
  }

  return segments;
}

export function searchTranscriptSegments(
  segments: TranscriptSegment[],
  query: string
): TranscriptSegment[] {
  const q = query.trim().toLowerCase();
  if (!q) return segments;
  return segments.filter(
    (s) => s.text.toLowerCase().includes(q) || (s.speaker?.toLowerCase().includes(q) ?? false)
  );
}

/**
 * Joins verbatim segments into readable paragraphs without rewriting or summarizing.
 */
export function buildReadableFullText(segments: TranscriptSegment[], sentencesPerParagraph = 4): string {
  if (segments.length === 0) return '';
  const paragraphs: string[] = [];
  let bucket: string[] = [];
  let lastSpeaker = '';

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const spk = seg.speaker || '';
    const text = seg.text.trim();
    if (!text) continue;
    if (spk && spk !== lastSpeaker && bucket.length > 0) {
      paragraphs.push(bucket.join(' '));
      bucket = [];
    }
    bucket.push(spk && spk !== lastSpeaker ? `${spk}: ${text}` : text);
    lastSpeaker = spk;
    if (bucket.length >= sentencesPerParagraph) {
      paragraphs.push(bucket.join(' '));
      bucket = [];
    }
  }
  if (bucket.length > 0) {
    paragraphs.push(bucket.join(' '));
  }
  return paragraphs.join('\n\n');
}

export function formatSegmentsForAi(segments: TranscriptSegment[], maxChars = 34000): string {
  return segments
    .slice(0, 320)
    .map((s) => `[${formatTimestamp(s.startSec)}] ${s.speaker ? `${s.speaker}: ` : ''}${s.text}`)
    .join('\n')
    .slice(0, maxChars);
}

export function buildLocalYouTubeNotes(
  title: string,
  segments: TranscriptSegment[],
  mode: YouTubeContentMode
): string {
  if (segments.length === 0) {
    return 'No transcript segments available.';
  }
  const full = segments.map((s) => s.text).join(' ');
  const sentences = full
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);

  if (mode === 'timestamp_outline') {
    const step = Math.max(1, Math.floor(segments.length / 8));
    const items: string[] = [`## ${title}`];
    for (let i = 0; i < segments.length; i += step) {
      const seg = segments[i];
      items.push(`- **${formatTimestamp(seg.startSec)}** — ${seg.text.slice(0, 140)}`);
    }
    return items.join('\n');
  }

  return [
    `## ${title}`,
    '',
    ...sentences.slice(0, 8).map((s, idx) => `${idx + 1}. ${s}`),
  ].join('\n');
}

function splitCleanSentences(sourceText: string, minLen = 16): string[] {
  const safe = sourceText
    .replace(/\b(Dr|Mr|Mrs|Ms|Prof|St|e\.g|i\.e|vs|etc)\./gi, '$1__DOT__')
    .replace(/\s+/g, ' ')
    .trim();
  const split = safe
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.replace(/__DOT__/g, '.').trim())
    .map((s) => s.replace(/^(?:(?:Dr|Mr|Mrs|Ms|Prof)\.\s+)?[A-Z][a-zA-Z]{1,24}(?:\s+[A-Z][a-zA-Z]{1,24})?:\s+/, '').trim())
    .filter((s) => s.length >= minLen);
  if (split.length > 0) return split;
  return sourceText
    .split(/\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10);
}

export function buildLocalQuestions(
  title: string,
  segments: TranscriptSegment[],
  count = 6,
  types: YouTubeQuestionType[] = ['short_answer', 'conceptual', 'application'],
  language: LanguageOption = 'english'
): GeneratedQuestionItem[] {
  const usable = segments.filter((s) => s.text.trim().length > 16);
  if (usable.length === 0) return [];
  const step = Math.max(1, Math.floor(usable.length / Math.max(1, count)));
  const picked: TranscriptSegment[] = [];
  for (let i = 0; i < usable.length && picked.length < count; i += step) {
    picked.push(usable[i]);
  }

  const isTamil = language === 'tamil';
  return picked.map((seg, idx) => {
    const t = types[idx % types.length] || 'short_answer';
    const marks = t === '10m' ? 10 : t === '5m' || t === 'long_answer' ? 5 : t === '1m' || t === 'mcq' ? 1 : 2;
    const shortTopic = seg.text.split(/\s+/).slice(0, 5).join(' ').replace(/[.,;:!?]+$/, '');
    const prompt = isTamil
      ? `[${formatTimestamp(seg.startSec)}] பகுதியில் "${shortTopic}" குறித்து கூறப்பட்டுள்ள முக்கிய கருத்து என்ன?`
      : `Based on "${title}" at [${formatTimestamp(seg.startSec)}], explain the key idea about "${shortTopic}".`;
    return {
      number: idx + 1,
      type: t,
      marks,
      difficulty: 'easy',
      prompt,
      timestampSec: Math.round(seg.startSec),
      topic: shortTopic,
    };
  });
}

export function buildLocalAnswers(
  questions: GeneratedQuestionItem[],
  segments: TranscriptSegment[],
  language: LanguageOption = 'english',
  marks: AnswerMarksOption = 2
): GeneratedAnswerItem[] {
  const isTamil = language === 'tamil';
  return questions.map((q, idx) => {
    let bestIdx = idx % Math.max(1, segments.length);
    let match = segments[bestIdx];
    if (typeof q.timestampSec === 'number' && segments.length > 0) {
      let bestDist = Infinity;
      segments.forEach((s, sIdx) => {
        const d = Math.abs(s.startSec - q.timestampSec!);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = sIdx;
          match = s;
        }
      });
    }

    const nearby = segments.slice(Math.max(0, bestIdx), Math.min(segments.length, bestIdx + 3));
    const baseText =
      match?.text ||
      (isTamil
        ? 'வீடியோ உரையில் உள்ள இந்த பகுதியைப் பார்க்கவும்.'
        : 'Refer to this transcript segment.');
    const combinedNearby = nearby.map((s) => s.text).join(' ').trim() || baseText;
    const words = combinedNearby
      .split(/[\s.,;:!?()[\]"'“”‘’]+/)
      .filter((w) => w.length >= 4)
      .slice(0, 5);

    const points = nearby.map((s) => s.text.trim()).filter(Boolean);
    let formattedAnswer = baseText;
    let diagramOrComparison: string | undefined;

    if (marks === 1) {
      formattedAnswer = baseText.split(/(?<=[.!?।])\s+/)[0] || baseText;
    } else if (marks === 2) {
      formattedAnswer = isTamil
        ? `• ${points[0] || baseText}${points[1] ? `\n• ${points[1]}` : ''}`
        : `• ${points[0] || baseText}${points[1] ? `\n• ${points[1]}` : ''}`;
    } else if (marks === 5) {
      formattedAnswer = isTamil
        ? `அறிமுகம்:\n${baseText}\n\nமுக்கிய கருத்துகள்:\n${points.map((p, i) => `${i + 1}. ${p}`).join('\n')}`
        : `Introduction:\n${baseText}\n\nKey Points from Video:\n${points.map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
    } else {
      const heading = isTamil ? 'விரிவான விளக்கம்' : 'Detailed Concept Breakdown';
      const summaryHeading = isTamil ? 'சுருக்கம் / முடிவுரை' : 'Conclusion';
      formattedAnswer = isTamil
        ? `அறிமுகம்:\n${baseText}\n\n${heading}:\n${points.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\n${summaryHeading}:\nஇந்தக் கருத்து வீடியோவில் [${formatTimestamp(match?.startSec ?? 0)}] பகுதியில் விளக்கப்பட்டுள்ளது.`
        : `Introduction:\n${baseText}\n\n${heading}:\n${points.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\n${summaryHeading}:\nThese core points summarize the explanation covered at [${formatTimestamp(match?.startSec ?? 0)}] in the video.`;
      diagramOrComparison = isTamil
        ? `[தொடக்கக் கருத்து] -> ${points[0]?.slice(0, 48) || baseText.slice(0, 48)} -> [முக்கிய பயன்பாடு]`
        : `[Core Concept] -> ${points[0]?.slice(0, 48) || baseText.slice(0, 48)} -> [Key Takeaway]`;
    }

    return {
      number: q.number,
      marks,
      answer: formattedAnswer,
      explanation: isTamil
        ? `${marks} மதிப்பெண் கட்டமைப்பில் வீடியோ உரையிலிருந்து நேரடியாக உருவாக்கப்பட்ட எளிய விளக்கம்.`
        : `Structured for a ${marks}-mark exam response directly from the spoken transcript around [${formatTimestamp(match?.startSec ?? 0)}].`,
      videoBasis: combinedNearby,
      ...(diagramOrComparison ? { diagramOrComparison } : {}),
      verificationStatus: 'unverified' as const,
      verificationNote: isTamil
        ? 'நேரலை Google தேடல் சரிபார்ப்பு இப்போது கிடைக்கவில்லை — எனவே வீடியோ உரையில் உள்ள தகவல்கள் மட்டுமே காட்டப்படுகின்றன.'
        : 'Google Search verification was unavailable for this offline fallback, so only transcript-grounded content is shown without external citations.',
      references: [],
      timestampSec: match ? Math.round(match.startSec) : q.timestampSec,
      keywords: words.length > 0 ? words : [isTamil ? 'முக்கிய_கருத்து' : 'concept'],
    };
  });
}

export function buildLocalMindMap(title: string, sourceText: string): MindMapData {
  const sentences = splitCleanSentences(sourceText, 16);
  const groupCount = Math.min(4, Math.max(2, Math.ceil(sentences.length / 3)));
  const perGroup = Math.max(1, Math.ceil(Math.min(12, sentences.length) / groupCount));

  const branches = Array.from({ length: groupCount }, (_, i) => {
    const slice = sentences.slice(i * perGroup, i * perGroup + perGroup);
    const head = slice[0] || `Section ${i + 1}`;
    return {
      id: `b_${i + 1}`,
      label: head.split(/\s+/).slice(0, 4).join(' ').replace(/[.,;:!?]+$/, ''),
      explanation: head,
      children: slice.slice(0, 3).map((s, j) => ({
        id: `b_${i + 1}_c_${j + 1}`,
        label: s.split(/\s+/).slice(0, 5).join(' ').replace(/[.,;:!?]+$/, ''),
        explanation: s,
        kind: (j === 0 ? 'concept' : j === 1 ? 'definition' : 'example') as 'concept' | 'definition' | 'example',
      })),
    };
  });

  return {
    title,
    centralSummary: sentences[0] || title,
    branches,
  };
}

export function buildLocalFlowchart(
  title: string,
  sourceText: string,
  flowType: FlowchartType = 'process',
  language: LanguageOption = 'english'
): FlowchartData {
  const check = isProceduralTranscript(sourceText, language);
  if (!check.isProcedural) {
    return {
      title,
      flowType,
      isProcedural: false,
      notProceduralReason: check.reason,
      nodes: [],
      edges: [],
    };
  }

  const sentences = splitCleanSentences(sourceText, 16).slice(0, 6);
  const nodes = sentences.map((s, idx) => {
    const isConditional = /(?:\bif\b|whether|decide|check|என்றால்|சரிபார்க்க)/i.test(s);
    return {
      id: `n_${idx + 1}`,
      label: s.split(/\s+/).slice(0, 4).join(' ').replace(/[.,;:!?]+$/, ''),
      detail: s,
      kind: (
        idx === 0
          ? 'start'
          : idx === sentences.length - 1
          ? 'end'
          : isConditional || (idx === Math.floor(sentences.length / 2) && flowType === 'decision')
          ? 'decision'
          : 'process'
      ) as 'start' | 'process' | 'decision' | 'output' | 'end',
    };
  });

  const edges = nodes.slice(0, -1).map((n, idx) => ({
    from: n.id,
    to: nodes[idx + 1].id,
    ...(n.kind === 'decision' ? { label: language === 'tamil' ? 'ஆம்' : 'Yes' } : {}),
  }));

  return {
    title,
    flowType,
    isProcedural: true,
    nodes,
    edges,
  };
}

/**
 * Checks whether a transcript contains enough sequential, procedural, algorithmic,
 * or decision cues (in English or Tamil) to merit a step-by-step flowchart.
 */
export function isProceduralTranscript(
  sourceText: string,
  language?: LanguageOption
): { isProcedural: boolean; reason: string } {
  const lower = sourceText.toLowerCase();
  const enCueRe = /\b(first|second|third|next|then|after that|finally|step\s*\d*|process|workflow|algorithm|procedure|method|stage|phase|input|output|if\s+.+then|otherwise|decide|decision|check whether|loop|repeat|cycle|pipeline|architecture|convert|reacts?|produces?)\b/g;
  const taCueRe = /(முதலில்|இரண்டாவது|மூன்றாவது|அடுத்து|பின்னர்|பிறகு|இறுதியாக|கடைசியாக|படி\s*\d*|செயல்முறை|வழிமுறை|முறை|நிலை|உள்ளீடு|வெளியீடு|என்றால்|இல்லையெனில்|முடிவு|சரிபார்க்க|மீண்டும்|சுழற்சி|உருவாக்கு|மாற்று)/g;

  const enMatches = lower.match(enCueRe) || [];
  const taMatches = sourceText.match(taCueRe) || [];
  const stepLines = (sourceText.match(/(?:^|\n)\s*(?:\d+[.)]|step\s+\d+|படி\s+\d+)/gi) || []).length;
  const uniqueCount = new Set([...enMatches, ...taMatches]).size;

  if (uniqueCount >= 3 || enMatches.length + taMatches.length >= 4 || stepLines >= 3) {
    return {
      isProcedural: true,
      reason: `Detected sequential/process cues (${uniqueCount} unique workflow terms).`,
    };
  }

  const isTamil = language === 'tamil' || /[\u0B80-\u0BFF]/.test(sourceText);
  return {
    isProcedural: false,
    reason: isTamil
      ? 'இந்த வீடியோவில் படிப்படியான செயல்முறை அல்லது பணிப்பாய்வு (workflow/process) விளக்கப்படவில்லை. எனவே பாய்வுப்படம் (Flowchart) தேவையில்லை — Mind Map மற்றும் கேள்வி-பதில்கள் பகுதியைப் பயன்படுத்தவும்.'
      : 'This video transcript is descriptive or conceptual rather than explaining a step-by-step process or workflow, so a flowchart is not applicable here. Use Mind Map and Questions & Answers to study this topic.',
  };
}
