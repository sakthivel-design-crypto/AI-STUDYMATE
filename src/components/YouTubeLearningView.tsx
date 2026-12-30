import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FolderPlus,
  GitBranch,
  Globe,
  HelpCircle,
  Loader2,
  Network,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  AnswerMarksOption,
  FlowchartData,
  GeneratedAnswerItem,
  GeneratedQuestionItem,
  LanguageOption,
  MindMapData,
  StudyDocument,
  YouTubeStudyItem,
} from '../types';
import {
  AiServiceError,
  requestFlowchart,
  requestMindMap,
  requestYouTubeAnswers,
  requestYouTubeQuestions,
  requestYouTubeTranscript,
  type YouTubeFallbackMeta,
  type YouTubeTranscriptResponse,
} from '../services/aiClient';
import {
  buildLocalAnswers,
  buildLocalFlowchart,
  buildLocalMindMap,
  buildLocalQuestions,
  buildYouTubeEmbedUrl,
  buildYouTubeTimestampUrl,
  detectSpokenLanguage,
  formatTimestamp,
  isProceduralTranscript,
  MARK_OPTIONS,
  searchTranscriptSegments,
  validateYouTubeUrl,
} from '../utils/youtubeUtils';
import {
  exportCombinedQAPdf,
  exportQATxt,
  exportSingleMarkAnswerPdf,
  exportTranscriptPdf,
  exportTranscriptTxt,
} from '../utils/exportUtils';
import { chunkPages, computeContentHash } from '../utils/pdfUtils';
import { MindMapView } from './MindMapView';
import { FlowchartView } from './FlowchartView';
import { CrystalAsset, triggerWaterRipple } from './CrystalVisuals';
import youtubeCrystalIcon from '../assets/images/icon_3d_youtube_learning_1798623656608.jpg';

type TabKey = 'video_transcript' | 'mindmap' | 'flowchart' | 'qa';

const TABS: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'video_transcript', label: 'Video & Transcript', icon: Play },
  { key: 'mindmap', label: 'Mind Map', icon: Network },
  { key: 'flowchart', label: 'Flowchart', icon: GitBranch },
  { key: 'qa', label: 'Questions & Answers', icon: HelpCircle },
];

interface ItemMeta {
  languageLabel?: string;
  durationSec?: number;
  sourceMethod?: string;
}

function safeParseJson<T>(raw?: string): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const YouTubeLearningView: React.FC = () => {
  const {
    youtubeItems,
    saveYouTubeItem,
    deleteYouTubeItem,
    addDocument,
    setView,
    setBreadcrumbs,
    setSubBackHandler,
    notify,
  } = useApp();

  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState('');
  const [processingStep, setProcessingStep] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);

  const [activeId, setActiveId] = useState<string | null>(youtubeItems[0]?.id ?? null);
  const [tab, setTab] = useState<TabKey>('video_transcript');
  const [playerStartSec, setPlayerStartSec] = useState(0);
  const [playerAutoplay, setPlayerAutoplay] = useState(false);

  // Honest error info when a YouTube video's captions and accessible audio cannot be transcribed
  const [unavailableMeta, setUnavailableMeta] = useState<(YouTubeFallbackMeta & { reason: string }) | null>(null);

  // Original transcript controls
  const [searchQuery, setSearchQuery] = useState('');
  const [transcriptViewMode, setTranscriptViewMode] = useState<'timestamps' | 'plain'>('timestamps');
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Study generators & mark-based Q&A controls
  const [mmLoading, setMmLoading] = useState(false);
  const [fcLoading, setFcLoading] = useState(false);
  const [qaLoading, setQaLoading] = useState(false);
  const [answeringQuestionNum, setAnsweringQuestionNum] = useState<number | null>(null);
  const [selectedMarks, setSelectedMarks] = useState<AnswerMarksOption>(5);
  const [qaFilter, setQaFilter] = useState<'separated' | 'questions' | 'answers'>('separated');
  const [exportingAnswerNum, setExportingAnswerNum] = useState<number | null>(null);
  const [exportingCombinedQa, setExportingCombinedQa] = useState(false);

  const activeItemRef = useRef<YouTubeStudyItem | null>(null);
  const saveLockRef = useRef<Promise<unknown>>(Promise.resolve());
  const playerAnchorRef = useRef<HTMLDivElement | null>(null);

  const activeItem = useMemo(
    () => youtubeItems.find((y) => y.id === activeId) || youtubeItems[0] || null,
    [youtubeItems, activeId]
  );

  useEffect(() => {
    activeItemRef.current = activeItem;
  }, [activeItem]);

  useEffect(() => {
    setSubBackHandler(() => {
      if (tab !== 'video_transcript') {
        setTab('video_transcript');
        return true;
      }
      return false;
    });
    return () => setSubBackHandler(null);
  }, [tab, setSubBackHandler]);

  useEffect(() => {
    const activeLabel = TABS.find((t) => t.key === tab)?.label || 'YouTube Learning';
    setBreadcrumbs([
      { label: 'Welcome Showcase', onClick: () => setView('home') },
      { label: 'YouTube Learning', onClick: () => setTab('video_transcript') },
      ...(activeItem ? [{ label: activeLabel }] : []),
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, activeItem?.id]);

  const itemMeta = useMemo<ItemMeta>(
    () => safeParseJson<ItemMeta>(activeItem?.generatedNotes?.['__meta__']?.content) || {},
    [activeItem]
  );

  const detectedLangInfo = useMemo(() => {
    if (!activeItem) return null;
    const base = detectSpokenLanguage(activeItem.fullText, activeItem.language === 'tamil' ? 'ta' : 'en');
    return {
      ...base,
      languageLabel: itemMeta.languageLabel || base.languageLabel,
    };
  }, [activeItem, itemMeta.languageLabel]);

  const storedMindMap = useMemo<MindMapData | null>(
    () => safeParseJson<MindMapData>(activeItem?.generatedNotes?.['__mindmap__']?.content),
    [activeItem]
  );

  const storedFlowchart = useMemo<FlowchartData | null>(
    () => safeParseJson<FlowchartData>(activeItem?.generatedNotes?.['__flowchart__']?.content),
    [activeItem]
  );

  const storedQuestions = useMemo<GeneratedQuestionItem[]>(
    () => safeParseJson<GeneratedQuestionItem[]>(activeItem?.generatedNotes?.['__questions__']?.content) || [],
    [activeItem]
  );

  const storedAnswers = useMemo<GeneratedAnswerItem[]>(
    () => safeParseJson<GeneratedAnswerItem[]>(activeItem?.generatedNotes?.['__answers__']?.content) || [],
    [activeItem]
  );

  const filteredSegments = useMemo(
    () => (activeItem ? searchTranscriptSegments(activeItem.segments, searchQuery) : []),
    [activeItem, searchQuery]
  );

  const plainTranscriptText = useMemo(() => {
    if (!activeItem) return '';
    return activeItem.segments
      .map((s) => `[${formatTimestamp(s.startSec)}] ${s.speaker ? `${s.speaker}: ` : ''}${s.text}`)
      .join('\n');
  }, [activeItem]);

  const mergeAndSaveNotes = async (
    baseItem: YouTubeStudyItem,
    entries: Array<{ key: string; content: string; source: 'ai' | 'local_fallback' }>
  ): Promise<YouTubeStudyItem> => {
    const run = async (): Promise<YouTubeStudyItem> => {
      const latest = activeItemRef.current?.id === baseItem.id ? activeItemRef.current : baseItem;
      const now = new Date().toISOString();
      const nextNotes = { ...latest.generatedNotes };
      for (const entry of entries) {
        nextNotes[entry.key] = {
          mode: entry.key,
          content: entry.content,
          source: entry.source,
          createdAt: now,
        };
      }
      const updated: YouTubeStudyItem = {
        ...latest,
        generatedNotes: nextNotes,
        updatedAt: now,
      };
      activeItemRef.current = updated;
      await saveYouTubeItem(updated);
      return updated;
    };
    const nextPromise = saveLockRef.current.then(run, run);
    saveLockRef.current = nextPromise.catch(() => undefined);
    return nextPromise;
  };

  const generateMindMapForItem = async (item: YouTubeStudyItem, langOpt: LanguageOption, languageLabel?: string) => {
    setMmLoading(true);
    try {
      const data = await requestMindMap({
        title: item.title,
        sourceText: item.fullText,
        language: langOpt,
        languageLabel,
      });
      await mergeAndSaveNotes(item, [{ key: '__mindmap__', content: JSON.stringify(data), source: 'ai' }]);
    } catch {
      const local = buildLocalMindMap(item.title, item.fullText);
      await mergeAndSaveNotes(item, [{ key: '__mindmap__', content: JSON.stringify(local), source: 'local_fallback' }]);
    } finally {
      setMmLoading(false);
    }
  };

  const generateFlowchartForItem = async (item: YouTubeStudyItem, langOpt: LanguageOption, languageLabel?: string) => {
    setFcLoading(true);
    try {
      const quickCheck = isProceduralTranscript(item.fullText, langOpt);
      if (item.fullText.length < 60 && !quickCheck.isProcedural) {
        const notProc: FlowchartData = {
          title: item.title,
          flowType: 'process',
          isProcedural: false,
          notProceduralReason: quickCheck.reason,
          nodes: [],
          edges: [],
        };
        await mergeAndSaveNotes(item, [{ key: '__flowchart__', content: JSON.stringify(notProc), source: 'local_fallback' }]);
        return;
      }

      const data = await requestFlowchart({
        title: item.title,
        sourceText: item.fullText,
        flowType: 'process',
        language: langOpt,
        languageLabel,
      });
      await mergeAndSaveNotes(item, [{ key: '__flowchart__', content: JSON.stringify(data), source: 'ai' }]);
    } catch {
      const local = buildLocalFlowchart(item.title, item.fullText, 'process', langOpt);
      await mergeAndSaveNotes(item, [{ key: '__flowchart__', content: JSON.stringify(local), source: 'local_fallback' }]);
    } finally {
      setFcLoading(false);
    }
  };

  const generateQuestionsAndAnswers = async (
    item: YouTubeStudyItem,
    langOpt: LanguageOption,
    languageLabel: string | undefined,
    marks: AnswerMarksOption
  ) => {
    setQaLoading(true);
    try {
      const qRes = await requestYouTubeQuestions({
        title: item.title,
        language: langOpt,
        languageLabel,
        difficulty: 'exam',
        count: 6,
        questionTypes: ['short_answer', 'conceptual', 'application'],
        segments: item.segments,
      });
      const questions = qRes.questions;
      const aRes = await requestYouTubeAnswers({
        title: item.title,
        language: langOpt,
        languageLabel,
        marks,
        questions,
        segments: item.segments,
      });
      await mergeAndSaveNotes(item, [
        { key: '__questions__', content: JSON.stringify(questions), source: 'ai' },
        { key: '__answers__', content: JSON.stringify(aRes.answers), source: 'ai' },
      ]);
    } catch {
      const localQs = buildLocalQuestions(
        item.title,
        item.segments,
        6,
        ['short_answer', 'conceptual', 'application'],
        langOpt
      );
      const localAns = buildLocalAnswers(localQs, item.segments, langOpt, marks);
      await mergeAndSaveNotes(item, [
        { key: '__questions__', content: JSON.stringify(localQs), source: 'local_fallback' },
        { key: '__answers__', content: JSON.stringify(localAns), source: 'local_fallback' },
      ]);
    } finally {
      setQaLoading(false);
    }
  };

  const generateAnswersForMarks = async (
    item: YouTubeStudyItem,
    questions: GeneratedQuestionItem[],
    marks: AnswerMarksOption,
    targetQuestion?: GeneratedQuestionItem
  ) => {
    if (questions.length === 0) return;
    const langOpt = item.language;
    const languageLabel = detectedLangInfo?.languageLabel;
    const targetList = targetQuestion ? [targetQuestion] : questions;

    if (targetQuestion) setAnsweringQuestionNum(targetQuestion.number);
    else setQaLoading(true);

    try {
      const aRes = await requestYouTubeAnswers({
        title: item.title,
        language: langOpt,
        languageLabel,
        marks,
        questions: targetList,
        segments: item.segments,
      });

      const merged = targetQuestion
        ? mergeAnswersByNumber(storedAnswers, aRes.answers)
        : aRes.answers;
      await mergeAndSaveNotes(item, [
        { key: '__answers__', content: JSON.stringify(merged), source: 'ai' },
      ]);
      const verifiedCount = aRes.answers.filter((a) => a.verificationStatus === 'verified').length;
      notify(
        verifiedCount > 0
          ? `Generated ${marks}-mark answers with Google Search references!`
          : `Generated ${marks}-mark answers from the transcript (web citations unavailable).`,
        verifiedCount > 0 ? 'success' : 'info'
      );
    } catch {
      const fallbackAnswers = buildLocalAnswers(targetList, item.segments, langOpt, marks);
      const merged = targetQuestion
        ? mergeAnswersByNumber(storedAnswers, fallbackAnswers)
        : fallbackAnswers;
      await mergeAndSaveNotes(item, [
        { key: '__answers__', content: JSON.stringify(merged), source: 'local_fallback' },
      ]);
      notify(`Generated ${marks}-mark transcript-grounded answers (offline fallback).`, 'info');
    } finally {
      setAnsweringQuestionNum(null);
      setQaLoading(false);
    }
  };

  const finalizeLoadedTranscript = async (payload: YouTubeTranscriptResponse) => {
    const langDetected = detectSpokenLanguage(
      payload.fullText,
      payload.languageOption === 'tamil' ? 'ta' : undefined
    );
    const languageOption: LanguageOption = payload.languageOption || langDetected.languageOption;
    const languageLabel = payload.languageLabel || langDetected.languageLabel;
    const now = new Date().toISOString();

    const metaNote: ItemMeta = {
      languageLabel,
      durationSec: payload.durationSec,
      sourceMethod: payload.source,
    };

    const item: YouTubeStudyItem = {
      id: `yt_${payload.videoId}_${Date.now()}`,
      ownerId: 'guest',
      videoId: payload.videoId,
      url: `https://www.youtube.com/watch?v=${payload.videoId}`,
      title: payload.title,
      author: payload.author || 'YouTube Creator',
      // Firestore rules accept 'youtube_captions' or 'manual_paste'; exact extraction method is stored in __meta__.sourceMethod
      source: payload.source === 'youtube_captions' ? 'youtube_captions' : 'manual_paste',
      language: languageOption,
      segments: payload.segments.slice(0, 400),
      fullText: payload.fullText.slice(0, 120000),
      generatedNotes: {
        __meta__: {
          mode: '__meta__',
          content: JSON.stringify(metaNote),
          source: 'local_fallback',
          createdAt: now,
        },
      },
      createdAt: now,
      updatedAt: now,
    };

    activeItemRef.current = item;
    await saveYouTubeItem(item);
    setActiveId(item.id);
    setPlayerStartSec(0);
    setPlayerAutoplay(false);
    setUnavailableMeta(null);
    setSearchQuery('');
    setTab('video_transcript');

    setProcessingStep('Step 3/3: Building Mind Map, Flowchart & Questions & Answers...');
    await Promise.allSettled([
      generateMindMapForItem(item, languageOption, languageLabel),
      generateFlowchartForItem(item, languageOption, languageLabel),
      generateQuestionsAndAnswers(item, languageOption, languageLabel, selectedMarks),
    ]);
  };

  const handleProcessVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError('');
    const check = validateYouTubeUrl(urlInput);
    if (!check.valid || !check.videoId) {
      setUrlError(check.error || 'Please enter a valid YouTube video URL.');
      return;
    }

    setIsProcessing(true);
    setUnavailableMeta(null);
    setProcessingStep('Step 1/3: Checking YouTube captions & accessible audio speech-to-text...');
    try {
      const res = await requestYouTubeTranscript({ url: urlInput, preferredLang: 'auto' });
      const methodLabel =
        res.source === 'audio_transcription'
          ? 'Audio Speech-to-Text'
          : 'YouTube Captions';
      setProcessingStep(
        `Step 2/3: Extracted ${res.languageLabel || 'spoken language'} via ${methodLabel} — preserving verbatim transcript...`
      );
      await finalizeLoadedTranscript(res);
      notify('Video transcribed! Original Transcript, Mind Map, Flowchart & Q&A are ready.', 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'This video could not be transcribed automatically.';
      if (err instanceof AiServiceError && err.meta) {
        setUnavailableMeta({
          ...err.meta,
          videoId: err.meta.videoId || check.videoId,
          reason: msg,
        });
      } else {
        setUnavailableMeta({
          videoId: check.videoId,
          title: `YouTube Video (${check.videoId})`,
          thumbnailUrl: `https://i.ytimg.com/vi/${check.videoId}/hqdefault.jpg`,
          reason: msg,
        });
      }
      setTab('video_transcript');
      notify('Could not transcribe this YouTube video automatically.', 'warning');
    } finally {
      setIsProcessing(false);
      setProcessingStep('');
    }
  };

  const handleJumpToTimestamp = (startSec: number) => {
    setPlayerStartSec(Math.max(0, Math.floor(startSec)));
    setPlayerAutoplay(true);
    setTab('video_transcript');
    playerAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleCopyTranscript = () => {
    if (!activeItem) return;
    navigator.clipboard?.writeText(plainTranscriptText).catch(() => undefined);
    setCopiedTranscript(true);
    notify('Original transcript copied to clipboard.', 'success');
    window.setTimeout(() => setCopiedTranscript(false), 1800);
  };

  const handleDownloadTranscriptPdf = async () => {
    if (!activeItem || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportTranscriptPdf(activeItem.title, activeItem.segments, {
        url: activeItem.url,
        author: activeItem.author,
        durationSec: itemMeta.durationSec,
        languageLabel: detectedLangInfo?.languageLabel,
      });
      notify('Complete Transcript PDF downloaded!', 'success');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSaveToDocuments = async () => {
    if (!activeItem) return;
    setSavingDoc(true);
    try {
      const fullBody = [
        activeItem.title,
        detectedLangInfo?.languageLabel ? `Spoken Language: ${detectedLangInfo.languageLabel}` : '',
        activeItem.author ? `Source: ${activeItem.author}` : '',
        activeItem.url ? `URL: ${activeItem.url}` : '',
        '',
        plainTranscriptText,
      ]
        .filter((l) => l !== '')
        .join('\n');
      const encoder = new TextEncoder();
      const bytes = encoder.encode(fullBody);
      const hash = await computeContentHash(bytes.buffer as ArrayBuffer);
      const chunks = chunkPages([{ pageNumber: 1, text: fullBody }]);
      const wordCount = fullBody.split(/\s+/).filter(Boolean).length;
      const now = new Date().toISOString();
      const docItem: StudyDocument = {
        id: `doc_yt_${activeItem.id}`,
        ownerId: 'guest',
        contentHash: hash,
        fileName: `${activeItem.title.slice(0, 56)} (Transcript).txt`,
        fileSize: bytes.byteLength,
        pageCount: 1,
        wordCount,
        isScanned: false,
        ocrUsed: false,
        subject: 'YouTube Transcript',
        status: 'ready',
        previewText: fullBody.slice(0, 480),
        chunks,
        summaries: {},
        messages: [],
        createdAt: now,
        updatedAt: now,
      };
      const result = await addDocument(docItem);
      notify(
        result.duplicate
          ? 'This transcript is already saved in My Documents.'
          : 'Saved transcript to My Documents!',
        result.duplicate ? 'info' : 'success'
      );
    } catch {
      notify('Could not save transcript to My Documents right now.', 'warning');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleDownloadSingleAnswerPdf = async (q: GeneratedQuestionItem, a: GeneratedAnswerItem) => {
    if (!activeItem || exportingAnswerNum !== null) return;
    setExportingAnswerNum(a.number);
    try {
      await exportSingleMarkAnswerPdf(activeItem.title, q, a);
      notify(`Downloaded Q${a.number} (${a.marks ?? selectedMarks}-Mark) Answer PDF!`, 'success');
    } finally {
      setExportingAnswerNum(null);
    }
  };

  const handleDownloadCombinedQaPdf = async () => {
    if (!activeItem || exportingCombinedQa || storedQuestions.length === 0) return;
    setExportingCombinedQa(true);
    try {
      await exportCombinedQAPdf(activeItem.title, storedQuestions, storedAnswers);
      notify('Downloaded Questions & Answers PDF!', 'success');
    } finally {
      setExportingCombinedQa(false);
    }
  };

  const answerByNumber = useMemo(() => {
    const map = new Map<number, GeneratedAnswerItem>();
    for (const a of storedAnswers) map.set(a.number, a);
    return map;
  }, [storedAnswers]);

  const playerVideoId =
    unavailableMeta?.videoId ||
    (activeItem?.videoId && activeItem.videoId !== 'manualVideo' ? activeItem.videoId : null);

  const playerTitle = unavailableMeta?.title || activeItem?.title || 'YouTube Video';
  const playerAuthor = unavailableMeta?.author || activeItem?.author || '';

  return (
    <div className="space-y-6">
      {/* Clean Liquid-Glass Header */}
      <section className="liquid-glass rounded-3xl p-5 sm:p-6 flex items-center gap-4">
        <CrystalAsset
          src={youtubeCrystalIcon}
          alt="YouTube Learning icon"
          fallback={<Play className="w-7 h-7" />}
          className="w-14 h-14 sm:w-16 sm:h-16 shrink-0"
        />
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0D78AD] dark:text-[#75CFF0]">
            YouTube Learning
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#123B56] dark:text-white leading-tight">
            YouTube Transcript, Visual Maps &amp; Mark-Based Q&amp;A
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
            Paste any YouTube link to extract the verbatim original-language transcript, inspect Mind Maps and Flowcharts, and generate 1, 2, 5, 13, or 16-mark answers verified with Google sources.
          </p>
        </div>
      </section>

      {/* Link-Only YouTube URL Input */}
      <section className="rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm">
        <form onSubmit={handleProcessVideo} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (urlError) setUrlError('');
            }}
            placeholder="Paste YouTube link (https://www.youtube.com/watch?v=..., youtu.be/..., or Shorts)..."
            aria-label="YouTube video URL"
            className="flex-1 rounded-xl border border-[#B7E8F8] dark:border-slate-700 bg-white/95 dark:bg-slate-950 px-4 py-2.5 text-sm text-[#123B56] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#36B9E8]"
          />
          <button
            type="submit"
            disabled={isProcessing}
            onClick={triggerWaterRipple}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {isProcessing ? 'Processing...' : 'Process Video'}
          </button>
        </form>

        {urlError && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{urlError}</span>
          </div>
        )}

        {isProcessing && (
          <div className="flex items-center gap-2.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-[#EDF9FF] dark:bg-[#0B283C] px-3.5 py-2.5 text-xs font-medium text-[#0D78AD] dark:text-[#75CFF0]">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            <span>{processingStep || 'Extracting spoken video content...'}</span>
          </div>
        )}

        {youtubeItems.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
              Processed Videos:
            </span>
            {youtubeItems.map((item) => {
              const selected = !unavailableMeta && activeItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-medium shrink-0 transition-colors ${
                    selected
                      ? 'border-[#36B9E8] bg-[#DFF5FF] dark:bg-[#123B56] text-[#0D78AD] dark:text-[#75CFF0]'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-[#123B56] dark:text-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(item.id);
                      setUnavailableMeta(null);
                      setPlayerStartSec(0);
                      setPlayerAutoplay(false);
                    }}
                    className="max-w-[190px] truncate text-left cursor-pointer"
                  >
                    {item.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => {
                      void deleteYouTubeItem(item.id);
                      if (activeId === item.id) setActiveId(null);
                    }}
                    className="text-slate-400 hover:text-[#E63946] p-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* EXACTLY 4-Tab Learning Workspace */}
      {activeItem || unavailableMeta ? (
        <section className="space-y-4">
          <div
            role="tablist"
            aria-label="YouTube learning sections"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {TABS.map((t) => {
              const Icon = t.icon;
              const isSelected = tab === t.key;
              const disabled = t.key !== 'video_transcript' && (!activeItem || Boolean(unavailableMeta));
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={disabled}
                  onClick={() => setTab(t.key)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'border border-white/90 dark:border-[#75CFF0]/25 bg-white/85 dark:bg-[#123B56]/65 text-[#123B56] dark:text-slate-200 hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E]'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* 1. VIDEO & TRANSCRIPT TAB */}
          {tab === 'video_transcript' && (
            <div ref={playerAnchorRef} className="space-y-5">
              {/* Video Player Card */}
              <div className="grid lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                  {playerVideoId ? (
                    <div className="aspect-video w-full bg-[#082032]">
                      <iframe
                        key={`${playerVideoId}_${playerStartSec}_${playerAutoplay}`}
                        src={buildYouTubeEmbedUrl(playerVideoId, playerStartSec, playerAutoplay)}
                        title={playerTitle}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    </div>
                  ) : (
                    <div className="aspect-video w-full bg-gradient-to-br from-[#DFF5FF] to-[#B7E8F8]/50 dark:from-[#0C2B42] dark:to-[#123B56] flex flex-col items-center justify-center p-6 text-center">
                      <Play className="w-10 h-10 text-[#0D78AD] dark:text-[#75CFF0] mb-2" aria-hidden="true" />
                      <p className="text-sm font-bold text-[#123B56] dark:text-white">YouTube Video Player</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        Paste a valid YouTube video URL above to load the player.
                      </p>
                    </div>
                  )}
                </div>

                {/* Video Metadata / Honest Extraction Status */}
                <div className="lg:col-span-5 rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    {!unavailableMeta && detectedLangInfo && activeItem && (
                      <span className="rounded-lg bg-[#DFF5FF] dark:bg-[#123B56] px-2.5 py-0.5 text-[11px] font-bold text-[#0D78AD] dark:text-[#75CFF0]">
                        Language: {detectedLangInfo.languageLabel}
                      </span>
                    )}
                    {!unavailableMeta && activeItem && (
                      <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {itemMeta.sourceMethod === 'audio_transcription'
                          ? 'Speech-to-Text'
                          : 'YouTube Captions'}
                      </span>
                    )}
                  </div>

                  <h2 className="font-display text-lg font-bold text-[#123B56] dark:text-white leading-snug">
                    {playerTitle}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    {playerAuthor && <span>{playerAuthor}</span>}
                    {!unavailableMeta && itemMeta.durationSec ? (
                      <span className="font-mono tabular-nums">{formatTimestamp(itemMeta.durationSec)}</span>
                    ) : null}
                    {playerVideoId && (
                      <a
                        href={buildYouTubeTimestampUrl(playerVideoId, playerStartSec)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:underline"
                      >
                        Open on YouTube <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  {unavailableMeta ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/40 p-4 space-y-1.5"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                        Video Could Not Be Transcribed
                      </p>
                      <p className="text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
                        {unavailableMeta.reason}
                      </p>
                    </div>
                  ) : activeItem ? (
                    <div className="rounded-xl border border-[#DFF5FF] dark:border-slate-800 bg-[#F8FCFF] dark:bg-[#0B283C]/65 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <p className="font-semibold text-[#123B56] dark:text-white">
                        Original spoken content preserved ({activeItem.segments.length} segments)
                      </p>
                      <p>
                        Click any timestamp in the transcript below to jump directly to that moment in the player.
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Dedicated Original Video Content Section */}
              {!unavailableMeta && activeItem && (
                <div className="rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#123B56] dark:text-white">
                        Original Video Content
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Complete verbatim transcript in {detectedLangInfo?.languageLabel || 'original spoken language'} — never summarized or rewritten.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={exportingPdf}
                        onClick={handleDownloadTranscriptPdf}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                        Download Transcript PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          exportTranscriptTxt(activeItem.title, activeItem.segments, {
                            url: activeItem.url,
                            author: activeItem.author,
                            durationSec: itemMeta.durationSec,
                            languageLabel: detectedLangInfo?.languageLabel,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/70 px-3 py-2 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Download TXT
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyTranscript}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/70 px-3 py-2 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] whitespace-nowrap cursor-pointer"
                      >
                        {copiedTranscript ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        Copy Transcript
                      </button>
                      <button
                        type="button"
                        disabled={savingDoc}
                        onClick={handleSaveToDocuments}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/70 px-3 py-2 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        {savingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderPlus className="w-3.5 h-3.5" />}
                        Save to My Documents
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search words in original transcript..."
                        className="w-full rounded-xl border border-[#B7E8F8] dark:border-slate-700 bg-white/95 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs sm:text-sm text-[#123B56] dark:text-white"
                      />
                    </div>
                    <div className="inline-flex rounded-xl border border-[#B7E8F8] dark:border-slate-700 p-0.5 bg-[#F8FCFF] dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setTranscriptViewMode('timestamps')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          transcriptViewMode === 'timestamps'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Timestamps
                      </button>
                      <button
                        type="button"
                        onClick={() => setTranscriptViewMode('plain')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          transcriptViewMode === 'plain'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Text Area
                      </button>
                    </div>
                  </div>

                  {transcriptViewMode === 'plain' ? (
                    <textarea
                      readOnly
                      aria-label="Original transcript text"
                      rows={16}
                      value={plainTranscriptText}
                      className="w-full rounded-xl border border-[#DFF5FF] dark:border-slate-800 bg-[#F8FCFF] dark:bg-slate-950 p-4 text-sm leading-7 text-[#123B56] dark:text-[#EDF8FE] focus:outline-none"
                    />
                  ) : (
                    <div className="max-h-[520px] overflow-y-auto space-y-2 pr-1">
                      {filteredSegments.map((seg, idx) => (
                        <div
                          key={`${seg.startSec}_${idx}`}
                          className="flex items-start gap-3 rounded-xl border border-[#DFF5FF] dark:border-slate-800 bg-[#F8FCFF]/90 dark:bg-[#0B283C]/65 p-3"
                        >
                          <button
                            type="button"
                            onClick={() => handleJumpToTimestamp(seg.startSec)}
                            title="Play from this timestamp"
                            className="font-mono text-[11px] font-bold tabular-nums text-[#0D78AD] dark:text-[#75CFF0] bg-[#DFF5FF] dark:bg-[#123B56] px-2.5 py-1 rounded-lg shrink-0 hover:bg-[#B7E8F8] cursor-pointer"
                          >
                            {formatTimestamp(seg.startSec)}
                          </button>
                          <p className="text-sm leading-relaxed text-[#123B56] dark:text-[#EDF8FE]">
                            {seg.speaker && (
                              <span className="font-bold text-[#0A618D] dark:text-[#75CFF0] mr-1.5">
                                {seg.speaker}:
                              </span>
                            )}
                            {seg.text}
                          </p>
                        </div>
                      ))}
                      {filteredSegments.length === 0 && (
                        <p className="text-center text-xs text-slate-500 py-8">No transcript lines match "{searchQuery}".</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. MIND MAP TAB */}
          {tab === 'mindmap' && activeItem && (
            <div className="rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#123B56] dark:text-white">
                    Mind Map
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Main topic, branches, subtopics, definitions &amp; examples extracted from the video ({detectedLangInfo?.languageLabel || 'Original Language'}).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={mmLoading}
                  onClick={() =>
                    generateMindMapForItem(activeItem, activeItem.language, detectedLangInfo?.languageLabel)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/70 px-3.5 py-2 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {mmLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  {storedMindMap ? 'Regenerate' : 'Generate Mind Map'}
                </button>
              </div>

              {mmLoading ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0D78AD]" />
                  <span>Building Mind Map from transcript...</span>
                </div>
              ) : storedMindMap ? (
                <MindMapView data={storedMindMap} />
              ) : (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Click Generate Mind Map to build a visual concept tree from this video.
                </p>
              )}
            </div>
          )}

          {/* 3. FLOWCHART TAB */}
          {tab === 'flowchart' && activeItem && (
            <div className="rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#123B56] dark:text-white">
                    Flowchart
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Start, Process, Decision, and End flow built strictly from sequential video steps.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={fcLoading}
                  onClick={() =>
                    generateFlowchartForItem(activeItem, activeItem.language, detectedLangInfo?.languageLabel)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/70 px-3.5 py-2 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {fcLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  {storedFlowchart ? 'Regenerate' : 'Generate Flowchart'}
                </button>
              </div>

              {fcLoading ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0D78AD]" />
                  <span>Analyzing transcript for process steps...</span>
                </div>
              ) : storedFlowchart ? (
                storedFlowchart.isProcedural === false || storedFlowchart.nodes.length === 0 ? (
                  <div className="rounded-2xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-[#EDF9FF]/75 dark:bg-[#0B283C]/70 p-6 text-center space-y-2">
                    <GitBranch className="w-8 h-8 mx-auto text-[#0D78AD] dark:text-[#75CFF0]" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-[#123B56] dark:text-white">
                      No Process or Workflow Detected
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
                      {storedFlowchart.notProceduralReason ||
                        'This video transcript does not explain a step-by-step process or workflow, so a flowchart is not generated. Use Mind Map and Questions & Answers to study this topic.'}
                    </p>
                  </div>
                ) : (
                  <FlowchartView data={storedFlowchart} />
                )
              ) : (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Click Generate Flowchart to analyze workflow steps in this transcript.
                </p>
              )}
            </div>
          )}

          {/* 4. QUESTIONS & ANSWERS TAB (MARK-BASED + GOOGLE-VERIFIED) */}
          {tab === 'qa' && activeItem && (
            <div className="rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-5 space-y-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#123B56] dark:text-white">
                    Questions &amp; Google-Verified Answers
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Questions from the video in {detectedLangInfo?.languageLabel || 'original language'}. Select a mark weight below to structure exam answers and verify facts with Google sources.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={qaLoading || exportingCombinedQa || storedQuestions.length === 0}
                    onClick={handleDownloadCombinedQaPdf}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {exportingCombinedQa ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                    Download Q&amp;A PDF
                  </button>
                  <button
                    type="button"
                    disabled={qaLoading || storedQuestions.length === 0}
                    onClick={() => exportQATxt(activeItem.title, storedQuestions, storedAnswers)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/70 px-3 py-2 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download TXT
                  </button>
                  <button
                    type="button"
                    disabled={qaLoading}
                    onClick={() =>
                      generateQuestionsAndAnswers(
                        activeItem,
                        activeItem.language,
                        detectedLangInfo?.languageLabel,
                        selectedMarks
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/70 px-3 py-2 text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {qaLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    Regenerate Q&amp;A
                  </button>
                </div>
              </div>

              {/* Mark Selector Bar (1, 2, 5, 13, 16 Marks) */}
              <div className="rounded-2xl border border-[#DFF5FF] dark:border-slate-800 bg-[#F8FCFF] dark:bg-[#0B283C]/65 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#123B56] dark:text-white">
                      Select Exam Mark Depth
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {MARK_OPTIONS.find((m) => m.marks === selectedMarks)?.hint}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={qaLoading || answeringQuestionNum !== null || storedQuestions.length === 0}
                    onClick={() => generateAnswersForMarks(activeItem, storedQuestions, selectedMarks)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {qaLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                    Generate {selectedMarks}-Mark Answers
                  </button>
                </div>

                <div className="flex flex-wrap gap-2" role="group" aria-label="Select mark weight">
                  {MARK_OPTIONS.map((opt) => {
                    const active = selectedMarks === opt.marks;
                    return (
                      <button
                        key={opt.marks}
                        type="button"
                        onClick={() => setSelectedMarks(opt.marks)}
                        aria-pressed={active}
                        className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'border border-[#B7E8F8] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#123B56] dark:text-slate-200 hover:bg-[#DFF5FF] dark:hover:bg-[#123B56]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean View Filter */}
              <div className="inline-flex rounded-xl border border-[#B7E8F8] dark:border-slate-700 p-0.5 bg-[#F8FCFF] dark:bg-slate-950">
                {(
                  [
                    { id: 'separated', label: 'Separated View' },
                    { id: 'questions', label: `Questions (${storedQuestions.length})` },
                    { id: 'answers', label: `Answers (${storedAnswers.length})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setQaFilter(opt.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      qaFilter === opt.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {qaLoading ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0D78AD]" />
                  <span>Generating {selectedMarks}-mark exam answers &amp; checking Google references...</span>
                </div>
              ) : storedQuestions.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No questions generated yet. Click Regenerate Q&amp;A to build questions from the transcript.
                </p>
              ) : (
                <div className={`grid gap-6 ${qaFilter === 'separated' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
                  {/* QUESTIONS LIST */}
                  {(qaFilter === 'separated' || qaFilter === 'questions') && (
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#0D78AD] dark:text-[#75CFF0]">
                        Questions
                      </h3>
                      <div className="space-y-3">
                        {storedQuestions.map((q) => (
                          <div
                            key={`q_${q.number}`}
                            className="rounded-xl border border-[#DFF5FF] dark:border-slate-800 bg-[#F8FCFF]/90 dark:bg-[#0B283C]/65 p-4 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                <span className="rounded-md bg-[#DFF5FF] dark:bg-[#123B56] px-2 py-0.5 text-[#0D78AD] dark:text-[#75CFF0]">
                                  Q{q.number}
                                </span>
                                {q.topic && (
                                  <span className="text-slate-600 dark:text-slate-300">{q.topic}</span>
                                )}
                                {typeof q.timestampSec === 'number' && (
                                  <button
                                    type="button"
                                    onClick={() => handleJumpToTimestamp(q.timestampSec!)}
                                    className="font-mono text-[#0D78AD] dark:text-[#75CFF0] hover:underline cursor-pointer"
                                  >
                                    [{formatTimestamp(q.timestampSec)}]
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={answeringQuestionNum !== null || qaLoading}
                                onClick={() =>
                                  generateAnswersForMarks(activeItem, storedQuestions, selectedMarks, q)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56] px-2.5 py-1 text-[11px] font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:bg-[#DFF5FF] cursor-pointer disabled:opacity-50"
                              >
                                {answeringQuestionNum === q.number ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3 h-3" />
                                )}
                                {selectedMarks}M Answer
                              </button>
                            </div>
                            <p className="text-sm font-semibold text-[#123B56] dark:text-white leading-relaxed">
                              {q.prompt}
                            </p>
                            {q.options && q.options.length > 0 && (
                              <ul className="space-y-1 pl-1 text-xs text-slate-600 dark:text-slate-300">
                                {q.options.map((opt, idx) => (
                                  <li key={idx}>
                                    <span className="font-semibold mr-1">{String.fromCharCode(65 + idx)})</span>
                                    {opt}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ANSWERS LIST */}
                  {(qaFilter === 'separated' || qaFilter === 'answers') && (
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Answers &amp; Explanations
                      </h3>
                      <div className="space-y-3">
                        {storedAnswers.map((a) => {
                          const linkedQ =
                            storedQuestions.find((q) => q.number === a.number) ||
                            ({
                              number: a.number,
                              type: 'short_answer',
                              marks: a.marks ?? selectedMarks,
                              difficulty: 'exam',
                              prompt: `Question ${a.number}`,
                            } satisfies GeneratedQuestionItem);
                          const isVerified =
                            a.verificationStatus === 'verified' &&
                            Array.isArray(a.references) &&
                            a.references.length > 0;
                          const marksVal = a.marks ?? selectedMarks;
                          const alreadyMatched = answerByNumber.has(a.number);
                          void alreadyMatched;

                          return (
                            <div
                              key={`a_${a.number}`}
                              className="rounded-xl border border-emerald-200/70 dark:border-emerald-500/25 bg-emerald-50/45 dark:bg-emerald-950/20 p-4 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-md bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                                    Answer {a.number} · {marksVal} {marksVal === 1 ? 'Mark' : 'Marks'}
                                  </span>
                                  {isVerified ? (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600/15 dark:bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                      Google-Verified
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                      <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                                      Unverified (Transcript-Only)
                                    </span>
                                  )}
                                  {typeof a.timestampSec === 'number' && (
                                    <button
                                      type="button"
                                      onClick={() => handleJumpToTimestamp(a.timestampSec!)}
                                      className="font-mono text-[11px] text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                                    >
                                      [{formatTimestamp(a.timestampSec)}]
                                    </button>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  disabled={exportingAnswerNum !== null}
                                  onClick={() => void handleDownloadSingleAnswerPdf(linkedQ, a)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-600/40 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
                                >
                                  {exportingAnswerNum === a.number ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <FileDown className="w-3 h-3" />
                                  )}
                                  Download Answer PDF
                                </button>
                              </div>

                              <div className="space-y-1">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                  Structured Exam Answer
                                </span>
                                <p className="text-sm font-medium text-[#123B56] dark:text-[#EDF8FE] leading-relaxed whitespace-pre-line">
                                  {a.answer}
                                </p>
                              </div>

                              {a.explanation && (
                                <div className="rounded-lg bg-white/85 dark:bg-slate-900/70 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                  <span className="font-bold text-[#0D78AD] dark:text-[#75CFF0] mr-1">
                                    Simple Step-by-Step Explanation:
                                  </span>
                                  {a.explanation}
                                </div>
                              )}

                              {(a.videoBasis || a.verifiedAdditions || a.corrections) && (
                                <div className="grid gap-2 text-xs">
                                  {a.videoBasis && (
                                    <div className="rounded-lg border border-[#DFF5FF] dark:border-slate-800 bg-white/80 dark:bg-slate-900/50 px-3 py-2 text-slate-600 dark:text-slate-300">
                                      <span className="font-bold text-[#123B56] dark:text-white mr-1">
                                        What the Video Says:
                                      </span>
                                      {a.videoBasis}
                                    </div>
                                  )}
                                  {a.verifiedAdditions && (
                                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/50 bg-white/80 dark:bg-slate-900/50 px-3 py-2 text-emerald-900 dark:text-emerald-200">
                                      <span className="font-bold mr-1">Verified Additions:</span>
                                      {a.verifiedAdditions}
                                    </div>
                                  )}
                                  {a.corrections && (
                                    <div className="rounded-lg border border-amber-200 dark:border-amber-700/50 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-amber-900 dark:text-amber-200">
                                      <span className="font-bold mr-1">Corrections / Clarifications:</span>
                                      {a.corrections}
                                    </div>
                                  )}
                                </div>
                              )}

                              {a.diagramOrComparison && (
                                <div className="rounded-lg border border-[#B7E8F8] dark:border-slate-700 bg-slate-950/95 text-sky-100 p-3 text-xs font-mono whitespace-pre-wrap overflow-x-auto">
                                  <p className="text-[10px] font-sans font-bold uppercase tracking-wider text-sky-300 mb-1">
                                    Diagram / Comparison
                                  </p>
                                  {a.diagramOrComparison}
                                </div>
                              )}

                              {isVerified ? (
                                <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-700/40 bg-white/90 dark:bg-slate-900/70 p-2.5 space-y-1">
                                  <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                                    <Globe className="w-3 h-3" aria-hidden="true" />
                                    Cited Google References
                                  </p>
                                  <ul className="space-y-1 text-xs">
                                    {a.references!.map((ref, rIdx) => (
                                      <li key={`${ref.url}_${rIdx}`}>
                                        <a
                                          href={ref.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-1 text-[#0D78AD] dark:text-[#75CFF0] hover:underline break-all"
                                        >
                                          {ref.title}
                                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        </a>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : a.verificationNote ? (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                  {a.verificationNote}
                                </p>
                              ) : null}

                              {a.keywords && a.keywords.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    Keywords:
                                  </span>
                                  {a.keywords.map((kw, idx) => (
                                    <span
                                      key={idx}
                                      className="rounded-md border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#123B56]/60 px-2 py-0.5 text-[11px] font-medium text-[#0D78AD] dark:text-[#75CFF0]"
                                    >
                                      {kw}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        /* Clean Link-Only Empty State */
        <section className="rounded-2xl border border-white/90 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-8 sm:p-10 text-center space-y-3 shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-2xl glass-droplet flex items-center justify-center text-[#0D78AD] dark:text-[#75CFF0]">
            <Play className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="font-display text-lg font-bold text-[#123B56] dark:text-white">
              Paste any YouTube video link to start learning
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Enter a YouTube URL above and click <strong>Process Video</strong>. AI StudyMate automatically extracts the spoken transcript in its original language (English, Tamil, and more), creates an interactive Mind Map and Flowchart, and generates 1, 2, 5, 13, or 16-mark answers with PDF exports.
            </p>
          </div>
        </section>
      )}
    </div>
  );
};

function mergeAnswersByNumber(
  existing: GeneratedAnswerItem[],
  incoming: GeneratedAnswerItem[]
): GeneratedAnswerItem[] {
  const byNum = new Map<number, GeneratedAnswerItem>();
  for (const item of existing) byNum.set(item.number, item);
  for (const item of incoming) byNum.set(item.number, item);
  return Array.from(byNum.values()).sort((a, b) => a.number - b.number);
}
