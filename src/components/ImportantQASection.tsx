import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Check,
  ChevronDown,
  Copy,
  FileDown,
  Languages,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {
  FlowchartData,
  GeneratedAnswerItem,
  GeneratedQuestionItem,
  LanguageOption,
  MindMapData,
  YouTubeStudyItem,
} from '../types';
import {
  buildLocalImportantQA,
  detectSubject,
  QA_LABELS,
  type ImportantQAItem,
  type ImportantQASet,
  type MarkGroup,
} from '../utils/importantQA';
import { createKeyedDedupe, generateImportantQA } from '../services/aiClient';
import { exportCombinedQAPdf, exportImportantQAPdf } from '../utils/exportUtils';
import { formatTimestamp } from '../utils/youtubeUtils';
import { FormattedProse, InlineFormatted } from './FormattedProse';

export const IMPORTANT_QA_KEY = (language: LanguageOption) => `__important_qa_${language}__`;
export const MARK_GROUPS: MarkGroup[] = [1, 2, 5, 16];

const MARK_STYLES: Record<MarkGroup, { chip: string; ring: string; dot: string }> = {
  1: { chip: 'bg-emerald-500 text-white', ring: 'border-emerald-300/80 dark:border-emerald-500/40', dot: 'bg-emerald-500' },
  2: { chip: 'bg-cyan-600 text-white', ring: 'border-cyan-300/80 dark:border-cyan-500/40', dot: 'bg-cyan-500' },
  5: { chip: 'bg-amber-500 text-white', ring: 'border-amber-300/90 dark:border-amber-500/40', dot: 'bg-amber-500' },
  16: { chip: 'bg-gradient-to-r from-rose-600 to-violet-600 text-white', ring: 'border-rose-300/90 dark:border-rose-500/40', dot: 'bg-rose-500' },
};

type LabelKey =
  | 'title' | 'subtitle' | 'all' | 'mark' | 'marks' | 'answer' | 'keyPoints'
  | 'downloadPdf' | 'regenerate' | 'copy' | 'copied' | 'copyAll' | 'subject'
  | 'sourceAi' | 'sourceLocal' | 'loading' | 'showAnswer' | 'hideAnswer' | 'empty';

const OWN_LABELS: Record<LanguageOption, Record<LabelKey, string>> = {
  english: {
    title: 'Important Questions', subtitle: 'Exam-ready questions & answers from this video, grouped by marks.',
    all: 'All', mark: 'Mark', marks: 'Marks', answer: 'Answer', keyPoints: 'Key Points',
    downloadPdf: 'Download PDF (All Marks + Notes)', regenerate: 'Regenerate', copy: 'Copy Q&A',
    copied: 'Copied', copyAll: 'Copy All', subject: 'Subject', sourceAi: 'AI Generated',
    sourceLocal: 'Local (Offline)', loading: 'Preparing important questions…',
    showAnswer: 'Show Answer', hideAnswer: 'Hide Answer',
    empty: 'No questions for this mark group yet. Tap Regenerate.',
  },
  simple_english: {
    title: 'Important Questions', subtitle: 'Easy questions and answers from this video, by marks.',
    all: 'All', mark: 'Mark', marks: 'Marks', answer: 'Answer', keyPoints: 'Main Points',
    downloadPdf: 'Download PDF (All + Notes)', regenerate: 'Make Again', copy: 'Copy',
    copied: 'Copied', copyAll: 'Copy All', subject: 'Subject', sourceAi: 'Made by AI',
    sourceLocal: 'Made Offline', loading: 'Making questions…',
    showAnswer: 'Show Answer', hideAnswer: 'Hide Answer',
    empty: 'No questions here yet. Tap Make Again.',
  },
  tamil: {
    title: 'முக்கியமான கேள்விகள்', subtitle: 'இந்த வீடியோவிலிருந்து மதிப்பெண் வாரியாகத் தேர்வுக்குத் தயாரான கேள்வி–விடைகள்.',
    all: 'அனைத்தும்', mark: 'மதிப்பெண்', marks: 'மதிப்பெண்கள்', answer: 'விடை', keyPoints: 'முக்கியக் குறிப்புகள்',
    downloadPdf: 'PDF பதிவிறக்கம் (அனைத்து மதிப்பெண்கள் + குறிப்புகள்)', regenerate: 'மீண்டும் உருவாக்கு', copy: 'கேள்வி–விடையை நகலெடு',
    copied: 'நகலெடுக்கப்பட்டது', copyAll: 'அனைத்தையும் நகலெடு', subject: 'பாடம்', sourceAi: 'AI உருவாக்கியது',
    sourceLocal: 'உள்ளூர் (ஆஃப்லைன்)', loading: 'முக்கியமான கேள்விகள் தயாராகின்றன…',
    showAnswer: 'விடையைக் காட்டு', hideAnswer: 'விடையை மறை',
    empty: 'இந்த மதிப்பெண் பிரிவில் இன்னும் கேள்விகள் இல்லை. மீண்டும் உருவாக்கு என்பதை அழுத்தவும்.',
  },
};

/** Prefer the shared QA_LABELS contract; fall back to local labels per key. */
function labelsFor(language: LanguageOption): Record<LabelKey, string> {
  const own = OWN_LABELS[language];
  try {
    const shared = (QA_LABELS as unknown as Record<string, Record<string, unknown>>)?.[language];
    if (!shared) return own;
    const pick = (...keys: string[]) => {
      for (const k of keys) if (typeof shared[k] === 'string' && shared[k]) return shared[k] as string;
      return undefined;
    };
    return {
      ...own,
      title: pick('title', 'importantQuestions', 'heading') ?? own.title,
      all: pick('all') ?? own.all,
      mark: pick('mark') ?? own.mark,
      marks: pick('marks') ?? own.marks,
      answer: pick('answer') ?? own.answer,
      keyPoints: pick('keyPoints', 'points') ?? own.keyPoints,
      sourceAi: pick('sourceAi') ?? own.sourceAi,
      sourceLocal: pick('sourceLocal') ?? own.sourceLocal,
      regenerate: pick('regenerate') ?? own.regenerate,
      copy: pick('copy') ?? own.copy,
      subject: pick('subject') ?? own.subject,
    };
  } catch {
    return own;
  }
}

export function markLabel(language: LanguageOption, m: MarkGroup): string {
  const shared = QA_LABELS[language];
  if (shared) return m === 1 ? shared.oneMark : m === 2 ? shared.twoMarks : m === 5 ? shared.fiveMarks : shared.sixteenMarks;
  const labels = OWN_LABELS[language];
  return `${m} ${m === 1 ? labels.mark : labels.marks}`;
}

function subjectString(raw: unknown): string | undefined {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    for (const k of ['subject', 'name', 'label']) {
      if (typeof o[k] === 'string' && (o[k] as string).trim()) return (o[k] as string).trim();
    }
  }
  return undefined;
}

function isValidQaSet(v: unknown): v is ImportantQASet {
  if (!v || typeof v !== 'object') return false;
  const g = (v as ImportantQASet).groups;
  return Boolean(g && MARK_GROUPS.some((m) => Array.isArray(g[m]) && g[m].length > 0));
}

export function parseStoredImportantQA(item: YouTubeStudyItem, language: LanguageOption): ImportantQASet | null {
  try {
    const raw = item.generatedNotes?.[IMPORTANT_QA_KEY(language)]?.content;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValidQaSet(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function sectionParts(item: ImportantQAItem): Array<{ heading?: string; body: string }> {
  const raw = (item as unknown as Record<string, unknown>).sections;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => {
      if (typeof s === 'string') return { body: s };
      if (s && typeof s === 'object') {
        const o = s as Record<string, unknown>;
        const heading = [o.heading, o.title, o.label].find((x) => typeof x === 'string') as string | undefined;
        const body = [o.body, o.content, o.text, o.answer].find((x) => typeof x === 'string') as string | undefined;
        return body ? { heading, body } : null;
      }
      return null;
    })
    .filter((x): x is { heading?: string; body: string } => Boolean(x?.body));
}

function itemToText(item: ImportantQAItem, labels: Record<LabelKey, string>): string {
  const lines = [`[${item.marks} ${item.marks === 1 ? labels.mark : labels.marks}] ${item.question}`, `${labels.answer}: ${item.answer}`];
  if (item.points?.length) lines.push(`${labels.keyPoints}:`, ...item.points.map((p) => `- ${p}`));
  for (const s of sectionParts(item)) lines.push(s.heading ? `${s.heading}: ${s.body}` : s.body);
  return lines.join('\n');
}

/** Mind map whose branches are the mark groups and leaves are Q&A topics. */
export function buildMindMapFromImportantQA(qaSet: ImportantQASet, title: string): MindMapData {
  const labels = labelsFor(qaSet.language);
  return {
    title,
    centralSummary: `${qaSet.subject} · ${labels.title}`,
    branches: MARK_GROUPS.filter((m) => qaSet.groups[m]?.length).map((m) => ({
      id: `qa-mm-${m}`,
      label: markLabel(qaSet.language, m),
      explanation: qaSet.groups[m].map((i) => i.topic || i.question).join(' · '),
      children: qaSet.groups[m].slice(0, 5).map((i, idx) => ({
        id: `qa-mm-${m}-${idx}`,
        label: (i.topic || i.question).slice(0, 64),
        explanation: i.answer.slice(0, 320),
        kind: 'concept' as const,
      })),
    })),
  };
}

/** Study-flow flowchart: recall → explain → apply → essay → revise, from Q&A topics. */
export function buildFlowchartFromImportantQA(qaSet: ImportantQASet, title: string): FlowchartData {
  const labels = labelsFor(qaSet.language);
  const top = (m: MarkGroup) => qaSet.groups[m]?.[0];
  const detail = (m: MarkGroup) =>
    (qaSet.groups[m] || []).map((i) => i.topic || i.question).slice(0, 3).join(' · ') || labels.title;
  const nodes: FlowchartData['nodes'] = [
    { id: 'qa-fc-start', label: title.slice(0, 64), detail: `${qaSet.subject} · ${labels.title}`, kind: 'start' },
    { id: 'qa-fc-1', label: `1 ${labels.mark}: ${top(1)?.topic || labels.title}`.slice(0, 64), detail: detail(1), kind: 'process' },
    { id: 'qa-fc-2', label: `2 ${labels.marks}: ${top(2)?.topic || labels.title}`.slice(0, 64), detail: detail(2), kind: 'process' },
    { id: 'qa-fc-5', label: `5 ${labels.marks}: ${top(5)?.topic || labels.title}`.slice(0, 64), detail: detail(5), kind: 'decision' },
    { id: 'qa-fc-16', label: `16 ${labels.marks}: ${top(16)?.topic || labels.title}`.slice(0, 64), detail: detail(16), kind: 'output' },
    { id: 'qa-fc-end', label: labels.downloadPdf.slice(0, 64), detail: labels.subtitle, kind: 'end' },
  ];
  return {
    title,
    flowType: 'process',
    isProcedural: true,
    nodes,
    edges: nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id })),
  };
}

/**
 * Single-generation guard, module-level so it survives unmount/remount
 * (tab switches). Key = video + language + transcript fingerprint, so:
 * - auto-generation fires once per video+language (English by default,
 *   set by the parent — never a second language in parallel);
 * - concurrent/remounted callers join the in-flight promise;
 * - a manual language switch generates only that language, once, and
 *   switching back reuses the cached/stored set;
 * - only the Regenerate button (force) creates a fresh set.
 */
const qaDedupe = createKeyedDedupe<ImportantQASet>();
const qaAttempted = new Set<string>();

function qaKey(item: YouTubeStudyItem, lang: LanguageOption): string {
  const text = item.fullText || '';
  let h = 5381;
  const sample = `${item.title}|${text.length}|${text.slice(0, 200)}|${text.slice(-200)}`;
  for (let i = 0; i < sample.length; i += 1) h = ((h << 5) + h + sample.charCodeAt(i)) >>> 0;
  return `${item.videoId || item.id}:${lang}:${h.toString(36)}`;
}

interface ImportantQASectionProps {
  item: YouTubeStudyItem;
  notes: string;
  language: LanguageOption;
  onLanguageChange: (language: LanguageOption) => void;
  onPersist: (qaSet: ImportantQASet, itemId: string) => Promise<void>;
  onSeek: (startSec: number) => void;
  notify: (message: string, kind?: 'success' | 'info' | 'warning') => void;
}

const LANGUAGE_OPTIONS: Array<{ id: LanguageOption; label: string }> = [
  { id: 'english', label: 'English' },
  { id: 'tamil', label: 'தமிழ்' },
  { id: 'simple_english', label: 'Simple English' },
];

export const ImportantQASection: React.FC<ImportantQASectionProps> = ({
  item,
  notes,
  language,
  onLanguageChange,
  onPersist,
  onSeek,
  notify,
}) => {
  const labels = useMemo(() => labelsFor(language), [language]);
  const [qaSet, setQaSet] = useState<ImportantQASet | null>(() => parseStoredImportantQA(item, language));
  const [loading, setLoading] = useState(false);
  const [markFilter, setMarkFilter] = useState<'all' | MarkGroup>('all');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [exportingPdf, setExportingPdf] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const languageRef = useRef(language);
  languageRef.current = language;
  const itemIdRef = useRef(item.id);
  itemIdRef.current = item.id;

  const generate = useCallback(
    async (lang: LanguageOption, force = false) => {
      const key = qaKey(item, lang);
      if (!force) {
        const stored = parseStoredImportantQA(item, lang);
        if (stored) {
          if (languageRef.current === lang && itemIdRef.current === item.id) setQaSet(stored);
          return;
        }
        const cached = qaDedupe.peek(key);
        if (cached) {
          if (languageRef.current === lang && itemIdRef.current === item.id) setQaSet(cached);
          return;
        }
      }
      const isCurrent = () => languageRef.current === lang && itemIdRef.current === item.id;
      if (isCurrent()) setLoading(true);
      try {
        // Joins the existing in-flight run for this video+language instead
        // of starting a second generation; force only bypasses the cache.
        const finalSet = await qaDedupe.run(
          key,
          async () => {
            let subject: string | undefined;
            try {
              subject = subjectString(detectSubject(item.title, item.segments));
            } catch {
              subject = undefined;
            }
            let next: ImportantQASet | null = null;
            try {
              const aiSet = await generateImportantQA({
                title: item.title,
                subject,
                language: lang,
                transcriptText: item.fullText,
                forceRegenerate: force,
              });
              if (isValidQaSet(aiSet)) next = aiSet;
            } catch {
              next = null; // e.g. AiServiceError NO_API_KEY → honest local fallback below
            }
            if (!next) {
              next = buildLocalImportantQA({ title: item.title, segments: item.segments, language: lang, subject });
            }
            await onPersist(next, item.id);
            return next;
          },
          { force }
        );
        // A slower generation for a language/video the student has since
        // left must not overwrite what they are looking at now.
        if (isCurrent()) {
          setQaSet(finalSet);
          setExpanded(new Set());
        }
      } catch {
        if (isCurrent()) {
          notify(
            lang === 'tamil'
              ? 'கேள்விகளை உருவாக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
              : 'Could not prepare important questions. Please try Regenerate.',
            'warning'
          );
        }
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    [item, notify, onPersist]
  );

  useEffect(() => {
    // Auto-generate exactly once per video+language. The parent defaults
    // language to English, so opening this tab never fires two languages;
    // another language is generated only when the student switches to it.
    const key = qaKey(item, language);
    const stored = parseStoredImportantQA(item, language);
    if (stored) {
      setQaSet(stored);
      qaAttempted.add(key);
      return;
    }
    const cached = qaDedupe.peek(key);
    if (cached) {
      setQaSet(cached);
      qaAttempted.add(key);
      return;
    }
    if (qaAttempted.has(key) && !qaDedupe.hasInFlight(key)) return;
    qaAttempted.add(key);
    void generate(language);
    // item identity changes when notes persist; key guards re-generation loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, language]);

  const counts = useMemo(() => {
    const c = {} as Record<MarkGroup, number>;
    for (const m of MARK_GROUPS) c[m] = qaSet?.groups[m]?.length ?? 0;
    return c;
  }, [qaSet]);
  const total = MARK_GROUPS.reduce((sum, m) => sum + counts[m], 0);
  const visibleGroups = markFilter === 'all' ? MARK_GROUPS : [markFilter];

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((v) => (v === id ? null : v)), 1600);
    } catch {
      notify(language === 'tamil' ? 'நகலெடுக்க முடியவில்லை.' : 'Copy failed in this browser.', 'warning');
    }
  };

  const handleDownloadPdf = async () => {
    if (!qaSet || exportingPdf) return;
    setExportingPdf(true);
    try {
      try {
        await exportImportantQAPdf({ title: item.title, videoUrl: item.url, author: item.author, qaSet, notes });
      } catch {
        // Fallback until exportImportantQAPdf lands: reuse the existing Q&A PDF exporter.
        const questions: GeneratedQuestionItem[] = [];
        const answers: GeneratedAnswerItem[] = [];
        let n = 0;
        for (const m of MARK_GROUPS) {
          for (const qa of qaSet.groups[m] || []) {
            n += 1;
            questions.push({ number: n, type: 'short_answer', marks: m, difficulty: 'exam', prompt: qa.question, topic: qa.topic, timestampSec: qa.timestampSec });
            answers.push({
              number: n, marks: m, explanation: '',
              answer: [qa.answer, ...(qa.points || []).map((p) => `• ${p}`), ...sectionParts(qa).map((s) => (s.heading ? `${s.heading}: ${s.body}` : s.body))].join('\n'),
              keywords: qa.keywords || [], timestampSec: qa.timestampSec,
            });
          }
        }
        await exportCombinedQAPdf(item.title, questions, answers);
      }
      notify(language === 'tamil' ? 'PDF பதிவிறக்கம் தொடங்கியது!' : 'Important Questions PDF downloaded!', 'success');
    } catch {
      notify(language === 'tamil' ? 'PDF உருவாக்க முடியவில்லை.' : 'Could not create the PDF right now.', 'warning');
    } finally {
      setExportingPdf(false);
    }
  };

  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-4 min-w-0">
      {/* Rose cinema banner */}
      <div className="section-banner card-3d rounded-3xl p-4 sm:p-5 flex items-start gap-3.5 min-w-0">
        <span className="icon-tile-3d flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">
          <BookOpenCheck className="h-6 w-6 text-white" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-tight break-words">{labels.title}</h2>
          <p className="text-xs sm:text-sm text-white/85 mt-0.5 break-words">{labels.subtitle}</p>
          {qaSet && (
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white">
                {labels.subject}: {qaSet.subject}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                {qaSet.source === 'ai' ? labels.sourceAi : labels.sourceLocal}
              </span>
              <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white">{total}</span>
            </div>
          )}
        </div>
      </div>

      {/* Language switch + actions */}
      <div className="flex flex-col gap-2.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            <Languages className="w-4 h-4 theme-accent-text" aria-hidden="true" />
            {language === 'tamil' ? 'மொழி' : 'Language'}
          </span>
          <div className="inline-flex flex-wrap rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-slate-950 p-1" role="group" aria-label="Question language">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={language === opt.id}
                disabled={loading}
                onClick={() => onLanguageChange(opt.id)}
                className={`min-h-[44px] rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60 ${
                  language === opt.id ? 'btn-theme text-white shadow-sm' : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!qaSet || exportingPdf || loading}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl btn-theme px-4 py-2.5 text-xs sm:text-sm font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {exportingPdf ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <FileDown className="w-4 h-4" aria-hidden="true" />}
            {labels.downloadPdf}
          </button>
          <button
            type="button"
            disabled={!qaSet || loading}
            onClick={() =>
              qaSet &&
              void copyText(
                '__all__',
                MARK_GROUPS.flatMap((m) => (qaSet.groups[m] || []).map((i) => itemToText(i, labels))).join('\n\n')
              )
            }
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-bold theme-accent-text cursor-pointer disabled:opacity-50"
          >
            {copiedId === '__all__' ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
            {copiedId === '__all__' ? labels.copied : labels.copyAll}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void generate(language, true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-bold theme-accent-text cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />}
            {labels.regenerate}
          </button>
        </div>
      </div>

      {qaSet?.languageNote && (
        <p className="flex items-start gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-500/30 px-3.5 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="break-words">{qaSet.languageNote}</span>
        </p>
      )}

      {/* Mark tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5" role="tablist" aria-label={labels.title}>
        {(['all', ...MARK_GROUPS] as const).map((m) => {
          const active = markFilter === m;
          const count = m === 'all' ? total : counts[m];
          return (
            <button
              key={String(m)}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMarkFilter(m)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer ${
                active
                  ? m === 'all'
                    ? 'btn-theme text-white shadow-sm'
                    : `${MARK_STYLES[m].chip} shadow-sm`
                  : 'border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
            >
              {m !== 'all' && <span className={`h-2 w-2 rounded-full ${active ? 'bg-white' : MARK_STYLES[m].dot}`} aria-hidden="true" />}
              {m === 'all' ? labels.all : markLabel(language, m)}
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${active ? 'bg-white/25 text-white' : 'bg-rose-100 dark:bg-rose-500/20 theme-accent-text'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {loading && qaSet && (
        <p className="flex items-center gap-2 text-xs sm:text-sm font-semibold theme-accent-text" role="status" aria-live="polite">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          {labels.loading}
        </p>
      )}

      {loading && !qaSet ? (
        <div className="py-14 flex flex-col items-center justify-center gap-2.5 text-sm text-slate-500" role="status">
          <Loader2 className="w-7 h-7 animate-spin theme-accent-text" aria-hidden="true" />
          <span>{labels.loading}</span>
        </div>
      ) : !qaSet || total === 0 ? (
        <p className="empty-state text-sm font-medium text-slate-500 dark:text-slate-400">{labels.empty}</p>
      ) : (
        <div className={`space-y-5 min-w-0 ${loading ? 'opacity-60 pointer-events-none' : ''}`} aria-busy={loading}>
          {visibleGroups.map((m) => {
            const items = qaSet.groups[m] || [];
            if (!items.length) return null;
            return (
              <section key={m} className="space-y-3 min-w-0" aria-label={`${m} ${labels.marks}`}>
                <h3 className="flex items-center gap-2 font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${MARK_STYLES[m].chip}`}>
                    {markLabel(language, m)}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">({items.length})</span>
                </h3>
                <div className="grid gap-3 min-w-0">
                  {items.map((qa, idx) => {
                    const open = expanded.has(qa.id) || m === 1;
                    const sections = sectionParts(qa);
                    return (
                      <article
                        key={qa.id}
                        className={`card-theme card-3d rounded-2xl border ${MARK_STYLES[m].ring} bg-white dark:bg-slate-900 p-4 space-y-3 min-w-0 shadow-sm`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${MARK_STYLES[m].chip}`}>
                            Q{idx + 1} · {m}M
                          </span>
                          {qa.topic && (
                            <span className="rounded-md bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold theme-accent-text break-words">
                              {qa.topic}
                            </span>
                          )}
                          {typeof qa.timestampSec === 'number' && (
                            <button
                              type="button"
                              onClick={() => onSeek(qa.timestampSec!)}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold theme-accent-text hover:underline cursor-pointer"
                              aria-label={`${formatTimestamp(qa.timestampSec)}`}
                            >
                              <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                              {formatTimestamp(qa.timestampSec)}
                            </button>
                          )}
                          <span className="flex-1" />
                          <button
                            type="button"
                            onClick={() => void copyText(qa.id, itemToText(qa, labels))}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-500/30 px-2.5 py-1 text-[11px] font-bold theme-accent-text cursor-pointer"
                          >
                            {copiedId === qa.id ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                            {copiedId === qa.id ? labels.copied : labels.copy}
                          </button>
                        </div>

                        <p className="text-sm sm:text-base font-semibold leading-relaxed text-slate-900 dark:text-white break-words">
                          <InlineFormatted content={qa.question} />
                        </p>

                        {m !== 1 && (
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => toggleExpanded(qa.id)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 px-3.5 py-2 text-xs font-bold theme-accent-text cursor-pointer"
                          >
                            {open ? labels.hideAnswer : labels.showAnswer}
                            <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                          </button>
                        )}

                        <div
                          className="grid transition-[grid-template-rows] duration-300 ease-out"
                          style={{ gridTemplateRows: open ? '1fr' : '0fr' }}
                        >
                          <div className="overflow-hidden min-h-0">
                            <div className="space-y-3 pt-0.5">
                              <div className="rounded-xl bg-rose-50/70 dark:bg-slate-950/60 border border-rose-100 dark:border-rose-500/20 px-3.5 py-3">
                                <p className="text-[11px] font-extrabold uppercase tracking-wider theme-accent-text mb-1">{labels.answer}</p>
                                <FormattedProse content={qa.answer} />
                              </div>
                              {qa.points && qa.points.length > 0 && (
                                <div>
                                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">{labels.keyPoints}</p>
                                  <ul className="space-y-1.5">
                                    {qa.points.map((point, pi) => (
                                      <li key={pi} className="flex gap-2 text-sm leading-relaxed text-slate-800 dark:text-slate-200 break-words">
                                        <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${MARK_STYLES[m].dot}`} aria-hidden="true" />
                                        <span className="min-w-0"><InlineFormatted content={point} /></span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {sections.map((s, si) => (
                                <div key={si} className="min-w-0">
                                  {s.heading && (
                                    <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-1 break-words">{s.heading}</h4>
                                  )}
                                  <FormattedProse content={s.body} />
                                </div>
                              ))}
                              {qa.keywords && qa.keywords.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {qa.keywords.map((kw, ki) => (
                                    <span key={ki} className="rounded-md border border-rose-200 dark:border-rose-500/30 px-2 py-0.5 text-[11px] font-semibold theme-accent-text break-words">
                                      {kw}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
