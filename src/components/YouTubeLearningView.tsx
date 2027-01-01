import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SectionScene } from './SectionScene';
import { FormattedProse } from './FormattedProse';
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
  requestYouTubeVideoNotes,
  type YouTubeFallbackMeta,
  type YouTubePreferredLang,
  type YouTubeTranscriptResponse,
} from '../services/aiClient';
import {
  buildLocalAnswers,
  buildLocalFlowchart,
  buildLocalMindMap,
  buildLocalQuestions,
  buildLocalYouTubeNotes,
  buildYouTubeEmbedUrl,
  buildYouTubeTimestampUrl,
  detectSpokenLanguage,
  formatTimestamp,
  isProceduralTranscript,
  MARK_OPTIONS,
  parseManualTranscript,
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
import {
  ImportantQASection,
  IMPORTANT_QA_KEY,
  buildFlowchartFromImportantQA,
  buildMindMapFromImportantQA,
  parseStoredImportantQA,
} from './ImportantQASection';
import type { ImportantQASet } from '../utils/importantQA';
import { decideVideoNotesFallback } from '../utils/youtubeFallback';
import { triggerWaterRipple } from './Visual3D';

type TabKey = 'video_transcript' | 'mindmap' | 'flowchart' | 'qa';

const TABS: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'video_transcript', label: 'Video & Transcript', icon: Play },
  { key: 'qa', label: 'Important Questions', icon: HelpCircle },
  { key: 'mindmap', label: 'Mind Map', icon: Network },
  { key: 'flowchart', label: 'Flowchart', icon: GitBranch },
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
  const [preferredLang, setPreferredLang] = useState<YouTubePreferredLang>('auto');
  const [manualText, setManualText] = useState('');
  const [showManualPaste, setShowManualPaste] = useState(false);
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
  const [diagramSource, setDiagramSource] = useState<'qa' | 'transcript'>('qa');
  // Important Q&A language: English by default, generated once. Deliberately
  // NOT the global preferredLanguage — that flipping (profile hydration or
  // a change elsewhere) used to auto-generate a second language set.
  // Tamil/Simple English generate only when the student switches here.
  const [importantQaLanguage, setImportantQaLanguage] = useState<LanguageOption>('english');
  const mindMapSvgRef = useRef<SVGSVGElement | null>(null);
  const flowchartSvgRef = useRef<SVGSVGElement | null>(null);

  const activeItemRef = useRef<YouTubeStudyItem | null>(null);
  // One Process run at a time: a double submit (Enter + click) must not
  // fire a second transcript/video-notes pair (quota discipline).
  const processingRef = useRef(false);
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
      { label: 'Dashboard', onClick: () => setView('dashboard') },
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

  const storedNotes = useMemo<string>(
    () => activeItem?.generatedNotes?.['__notes__']?.content || '',
    [activeItem]
  );

  const storedAnswers = useMemo<GeneratedAnswerItem[]>(
    () => safeParseJson<GeneratedAnswerItem[]>(activeItem?.generatedNotes?.['__answers__']?.content) || [],
    [activeItem]
  );

  const storedImportantQA = useMemo<ImportantQASet | null>(
    () => (activeItem ? parseStoredImportantQA(activeItem, importantQaLanguage) : null),
    [activeItem, importantQaLanguage]
  );

  const qaMindMap = useMemo<MindMapData | null>(
    () => (activeItem && storedImportantQA ? buildMindMapFromImportantQA(storedImportantQA, activeItem.title) : null),
    [activeItem, storedImportantQA]
  );

  const qaFlowchart = useMemo<FlowchartData | null>(
    () => (activeItem && storedImportantQA ? buildFlowchartFromImportantQA(storedImportantQA, activeItem.title) : null),
    [activeItem, storedImportantQA]
  );

  const shownMindMap = diagramSource === 'qa' && qaMindMap ? qaMindMap : storedMindMap;
  const shownFlowchart = diagramSource === 'qa' && qaFlowchart ? qaFlowchart : storedFlowchart;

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
      segments: payload.segments.slice(0, 1600),
      fullText: payload.fullText.slice(0, 160000),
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

    // Build local study material instantly so the transcript, notes, mind
    // map, flowchart and Q&A are usable immediately — including when no
    // Gemini key is configured on the server. AI generation then upgrades
    // these in the background without blocking the user.
    const localQuestions = buildLocalQuestions(
      item.title,
      item.segments,
      6,
      ['short_answer', 'conceptual', 'application'],
      languageOption
    );
    const localEntries: Array<{ key: string; content: string; source: 'local_fallback' }> = [
      { key: '__notes__', content: buildLocalYouTubeNotes(item.title, item.segments, 'detailed_notes'), source: 'local_fallback' },
      { key: '__mindmap__', content: JSON.stringify(buildLocalMindMap(item.title, item.fullText)), source: 'local_fallback' },
      { key: '__flowchart__', content: JSON.stringify(buildLocalFlowchart(item.title, item.fullText, 'process', languageOption)), source: 'local_fallback' },
      { key: '__questions__', content: JSON.stringify(localQuestions), source: 'local_fallback' },
      {
        key: '__answers__',
        content: JSON.stringify(buildLocalAnswers(localQuestions, item.segments, languageOption, selectedMarks)),
        source: 'local_fallback',
      },
    ];
    for (const entry of localEntries) {
      item.generatedNotes[entry.key] = {
        mode: entry.key,
        content: entry.content,
        source: entry.source,
        createdAt: now,
      };
    }

    activeItemRef.current = item;
    await saveYouTubeItem(item);
    setActiveId(item.id);
    setPlayerStartSec(0);
    setPlayerAutoplay(false);
    setUnavailableMeta(null);
    setShowManualPaste(false);
    setSearchQuery('');
    setTab('video_transcript');

    // Background AI upgrade (fire-and-forget): each generator falls back to
    // the same local material on failure, so nothing is lost without AI.
    if (payload.source === 'ai_video_summary') return;
    void Promise.allSettled([
      generateMindMapForItem(item, languageOption, languageLabel),
      generateFlowchartForItem(item, languageOption, languageLabel),
      generateQuestionsAndAnswers(item, languageOption, languageLabel, selectedMarks),
    ]);
  };

  const handleManualPaste = async () => {
    const segments = parseManualTranscript(manualText);
    if (segments.length === 0) {
      notify('Paste some transcript text first (plain text, [MM:SS] lines, or SRT/VTT subtitles).', 'warning');
      return;
    }
    const videoId = unavailableMeta?.videoId || validateYouTubeUrl(urlInput).videoId || 'manualVideo';
    setIsProcessing(true);
    try {
      await finalizeLoadedTranscript({
        videoId,
        title: unavailableMeta?.title || 'Pasted Transcript',
        author: unavailableMeta?.author || 'Manual paste',
        thumbnailUrl: unavailableMeta?.thumbnailUrl,
        segments,
        fullText: segments.map((s) => s.text).join(' '),
        source: 'manual_paste',
      });
      setManualText('');
      notify('Transcript loaded! Notes, Mind Map, Flowchart & Q&A are ready.', 'success');
    } finally {
      setIsProcessing(false);
      setProcessingStep('');
    }
  };

  const handleProcessVideo = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (processingRef.current) return;
    setUrlError('');
    const check = validateYouTubeUrl(urlInput);
    if (!check.valid || !check.videoId) {
      setUrlError(check.error || 'Please enter a valid YouTube video URL.');
      return;
    }

    processingRef.current = true;
    setIsProcessing(true);
    setUnavailableMeta(null);
    setProcessingStep('Step 1/3: Captions check panren (manual & auto-generated)...');
    try {
      let res: YouTubeTranscriptResponse;
      try {
        res = await requestYouTubeTranscript({ url: urlInput, preferredLang });
      } catch (captionErr) {
        const code = captionErr instanceof AiServiceError ? captionErr.code : '';
        const captionMeta = captionErr instanceof AiServiceError ? captionErr.meta : undefined;
        // Captions disabled/blocked — AND unavailable-classified — all
        // fall back to Gemini video notes automatically. A
        // captions-disabled lecture can be classified VIDEO_UNAVAILABLE
        // by the caption strategies (Vel's kTDj0_pNCII did exactly
        // that), and oEmbed/noembed both 404 for it from server egress
        // (region/datacenter), so probes are advisory only — Gemini is
        // the final arbiter of truly private/deleted. Exactly one
        // video-notes call per Process click; cached + deduped
        // client- and server-side, failures negative-cached server-side
        // when probes also said unavailable.
        const fallback = decideVideoNotesFallback({
          transcriptCode: code,
          publicStatus: captionMeta?.publicStatus,
          fallbackEligible: captionMeta?.fallbackEligible,
        });
        if (!fallback.eligible) throw captionErr;
        setProcessingStep(
          code === 'VIDEO_UNAVAILABLE'
            ? 'Step 2/3: Captions kedaikala — AI video paathu notes create panren, konja neram aagum...'
            : 'Step 2/3: Indha video ku captions illa — AI video paathu notes create panren, konja neram aagum...'
        );
        try {
          res = await requestYouTubeVideoNotes({ url: urlInput, preferredLang });
        } catch (notesErr) {
          // Visible, honest combined error: what captions said + what
          // the AI fallback said, keeping the best title/thumbnail meta.
          const notesMeta = notesErr instanceof AiServiceError ? notesErr.meta : undefined;
          const captionMsg = captionErr instanceof Error ? captionErr.message : '';
          const notesMsg =
            notesErr instanceof Error
              ? notesErr.message
              : 'AI video notes create panna mudiyala.';
          throw new AiServiceError(
            `Captions: ${captionMsg} AI video notes: ${notesMsg}`,
            notesErr instanceof AiServiceError ? notesErr.code : 'AI_VIDEO_FAILED',
            notesErr instanceof AiServiceError ? notesErr.status : 502,
            { ...captionMeta, ...notesMeta, videoId: notesMeta?.videoId || captionMeta?.videoId }
          );
        }
      }
      const methodLabel =
        res.source === 'ai_video_summary'
          ? 'AI Video Notes (captions illa)'
          : res.source === 'audio_transcription'
            ? 'Audio Speech-to-Text'
            : 'YouTube Captions';
      setProcessingStep(
        `Step 3/3: ${methodLabel} ready — notes, mind map & Q&A build panren...`
      );
      await finalizeLoadedTranscript(res);
      notify(
        res.source === 'ai_video_summary'
          ? 'AI video notes ready! Captions illadha video ku timestamped notes, Mind Map, Flowchart & Q&A ready.'
          : 'Video transcribed! Original Transcript, Mind Map, Flowchart & Q&A are ready.',
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Indha video process panna mudiyala. Retry pannunga illa transcript paste pannunga.';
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
      setShowManualPaste(true);
      notify('Video process panna mudiyala — error paarunga, Retry illa manual paste pannunga.', 'warning');
    } finally {
      processingRef.current = false;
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
    <div className="space-y-6 min-w-0 max-w-full overflow-x-clip">
      {/* Section banner header (rose YouTube theme) */}
      <section className="section-banner card-3d rounded-3xl p-5 sm:p-6 flex items-center gap-4">
        <SectionScene view="youtube" />
        <span className="icon-tile-3d flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-[1.4rem] bg-white/20">
          <Play className="h-7 w-7 fill-current text-white" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="type-eyebrow text-white/85">
            YouTube Learning
          </p>
          <h1 className="type-h1 font-display font-bold text-white leading-tight">
            YouTube Transcript, Visual Maps &amp; Mark-Based Q&amp;A
          </h1>
          <p className="type-body text-white/85 mt-1">
            Paste any YouTube link — captions irundha transcript, captions illana AI video paathu timestamped notes. Mind Maps, Flowcharts, 1/2/5/16-mark Q&A ready aagum.
          </p>
        </div>
      </section>

      {/* Link-Only YouTube URL Input */}
      <section className="card-theme card-3d rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm min-w-0">
        <label htmlFor="yt-url-input" className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          YouTube link paste pannunga
        </label>
        <form onSubmit={handleProcessVideo} className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_auto] items-stretch gap-2.5 min-w-0">
          <input
            id="yt-url-input"
            type="text"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (urlError) setUrlError('');
            }}
            placeholder="Paste YouTube link (watch, youtu.be, or Shorts)..."
            aria-label="YouTube video URL"
            className="flex-1 min-w-0 w-full min-h-[44px] rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 bg-white/95 dark:bg-slate-950 px-4 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
          />
          <select
            value={preferredLang}
            onChange={(e) => setPreferredLang(e.target.value as YouTubePreferredLang)}
            aria-label="Preferred caption language"
            className="w-full md:w-auto min-h-[44px] rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 bg-white/95 dark:bg-slate-950 px-3 py-2.5 text-base sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)] cursor-pointer"
          >
            <option value="auto">Captions: Auto</option>
            <option value="en">Captions: English</option>
            <option value="ta">Captions: Tamil</option>
            <option value="hi">Captions: Hindi</option>
          </select>
          <button
            type="submit"
            disabled={isProcessing}
            onClick={triggerWaterRipple}
            className="inline-flex w-full md:w-auto min-h-[48px] items-center justify-center gap-2 rounded-xl btn-theme px-6 py-2.5 text-sm font-bold text-white whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {isProcessing ? 'Processing...' : 'Process Video'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => setShowManualPaste((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold theme-accent-text hover:underline cursor-pointer"
          aria-expanded={showManualPaste}
        >
          {showManualPaste ? 'Hide manual transcript paste' : 'No captions? Paste a transcript manually'}
        </button>

        {showManualPaste && (
          <div className="rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 bg-[color:var(--accent-soft)] dark:bg-slate-950 p-3.5 space-y-2.5 min-w-0">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              On YouTube, open the video, tap <strong>… → Open transcript</strong>, copy the text and paste it
              here. Plain text, <span className="font-mono">[MM:SS]</span> lines, and SRT/VTT subtitles all work.
              Notes, mind map, flowchart and Q&amp;A are built from it instantly.
            </p>
            <textarea
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              rows={6}
              aria-label="Paste transcript text"
              placeholder="Paste transcript text here..."
              className="w-full min-w-0 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-base sm:text-sm leading-relaxed text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
            />
            <button
              type="button"
              disabled={isProcessing || manualText.trim().length === 0}
              onClick={() => void handleManualPaste()}
              className="inline-flex w-full sm:w-auto min-h-[44px] items-center justify-center gap-2 rounded-xl btn-theme px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Use Pasted Transcript
            </button>
          </div>
        )}

        {urlError && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{urlError}</span>
          </div>
        )}

        {isProcessing && (
          <div role="status" aria-live="polite" className="flex items-center gap-2.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] px-3.5 py-2.5 text-xs font-medium theme-accent-text">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            <span className="flex-1">{processingStep || 'Video process panren...'}</span>
            <span className="hidden sm:block h-1.5 w-28 overflow-hidden rounded-full bg-white/60 dark:bg-slate-800" aria-hidden="true">
              <span className="block h-full w-1/2 animate-pulse rounded-full bg-[color:var(--accent)]" />
            </span>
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
                      ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] theme-accent-text'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 theme-accent-text dark:text-slate-200'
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
                    className="text-slate-400 hover:text-[#E63946] min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center cursor-pointer"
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
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'btn-theme text-white shadow-md'
                      : 'border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/85 dark:bg-[color:var(--accent-soft)] theme-accent-text dark:text-slate-200 hover:bg-[color:var(--accent-soft)] dark:hover:bg-[color:var(--accent-soft)]'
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
                <div className="card-theme lg:col-span-7 rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                  {playerVideoId ? (
                    <div className="aspect-video w-full bg-[#0B1020]">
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
                    <div className="aspect-video w-full bg-[color:var(--accent-soft)] flex flex-col items-center justify-center p-6 text-center">
                      <Play className="w-10 h-10 theme-accent-text mb-2" aria-hidden="true" />
                      <p className="text-sm font-bold text-slate-900 dark:text-white">YouTube Video Player</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        Paste a valid YouTube video URL above to load the player.
                      </p>
                    </div>
                  )}
                </div>

                {/* Video Metadata / Honest Extraction Status */}
                <div className="card-theme card-3d lg:col-span-5 rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    {!unavailableMeta && detectedLangInfo && activeItem && (
                      <span className="rounded-lg bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-bold theme-accent-text">
                        Language: {detectedLangInfo.languageLabel}
                      </span>
                    )}
                    {!unavailableMeta && activeItem && (
                      <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {itemMeta.sourceMethod === 'ai_video_summary'
                          ? 'AI Video Notes (captions illa)'
                          : itemMeta.sourceMethod === 'audio_transcription'
                            ? 'Speech-to-Text'
                            : 'YouTube Captions'}
                      </span>
                    )}
                  </div>

                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-snug">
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
                        className="inline-flex items-center gap-1 font-semibold theme-accent-text hover:underline"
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
                      <p className="text-xs text-amber-950 dark:text-amber-100 leading-relaxed break-words">
                        {unavailableMeta.reason}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1.5">
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => void handleProcessVideo()}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          Retry Extraction
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowManualPaste(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400 dark:border-amber-500/50 bg-white/80 dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 cursor-pointer"
                        >
                          Paste Transcript Manually
                        </button>
                      </div>
                    </div>
                  ) : activeItem ? (
                    <div className="rounded-xl border border-[color:var(--accent)] dark:border-slate-800 bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {itemMeta.sourceMethod === 'ai_video_summary'
                          ? `AI video notes ready (${activeItem.segments.length} timestamped points) — idhu verbatim transcript illa`
                          : `Original spoken content preserved (${activeItem.segments.length} segments)`}
                      </p>
                      <p>
                        Click any timestamp below to jump directly to that moment in the player.
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Dedicated Original Video Content Section */}
              {!unavailableMeta && activeItem && (
                <div className="card-theme card-3d rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display type-h3 font-bold text-slate-900 dark:text-white">
                        {itemMeta.sourceMethod === 'ai_video_summary' ? 'AI Video Notes (Timestamped)' : 'Original Video Content'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {itemMeta.sourceMethod === 'ai_video_summary'
                          ? 'Captions illadhadhala AI video paathu create panna notes — mukkiyamana points ellame timestamp oda.'
                          : `Complete verbatim transcript in ${detectedLangInfo?.languageLabel || 'original spoken language'} — never summarized or rewritten.`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={exportingPdf}
                        onClick={handleDownloadTranscriptPdf}
                        className="inline-flex items-center gap-1.5 rounded-xl btn-theme px-3.5 py-2 min-h-[44px] text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-60"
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
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-3 py-2 min-h-[44px] text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Download TXT
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyTranscript}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-3 py-2 min-h-[44px] text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer"
                      >
                        {copiedTranscript ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        Copy Transcript
                      </button>
                      <button
                        type="button"
                        disabled={savingDoc}
                        onClick={handleSaveToDocuments}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-3 py-2 min-h-[44px] text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer disabled:opacity-60"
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
                        className="w-full min-h-[44px] rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 bg-white/95 dark:bg-slate-950 pl-9 pr-3 py-2 text-base sm:text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="inline-flex rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 p-0.5 bg-[color:var(--accent-soft)] dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setTranscriptViewMode('timestamps')}
                        className={`rounded-lg px-3 py-1.5 min-h-[44px] text-xs font-semibold cursor-pointer ${
                          transcriptViewMode === 'timestamps'
                            ? 'btn-theme text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Timestamps
                      </button>
                      <button
                        type="button"
                        onClick={() => setTranscriptViewMode('plain')}
                        className={`rounded-lg px-3 py-1.5 min-h-[44px] text-xs font-semibold cursor-pointer ${
                          transcriptViewMode === 'plain'
                            ? 'btn-theme text-white'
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
                      className="w-full min-w-0 rounded-xl border border-[color:var(--accent)] dark:border-slate-800 bg-[color:var(--accent-soft)] dark:bg-slate-950 p-4 text-base sm:text-sm leading-7 text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  ) : (
                    <div className="max-h-[520px] overflow-y-auto space-y-2 pr-1">
                      {filteredSegments.map((seg, idx) => (
                        <div
                          key={`${seg.startSec}_${idx}`}
                          className="flex items-start gap-3 rounded-xl border border-[color:var(--accent)] dark:border-slate-800 bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] p-3 min-w-0"
                        >
                          <button
                            type="button"
                            onClick={() => handleJumpToTimestamp(seg.startSec)}
                            title="Play from this timestamp"
                            className="font-mono text-[11px] font-bold tabular-nums theme-accent-text bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] px-2.5 min-h-[44px] inline-flex items-center rounded-lg shrink-0 hover:bg-[color:var(--accent-soft)] cursor-pointer"
                          >
                            {formatTimestamp(seg.startSec)}
                          </button>
                          <p className="text-sm leading-relaxed text-slate-900 dark:text-slate-100 min-w-0 break-words">
                            {seg.speaker && (
                              <span className="font-bold theme-accent-text mr-1.5">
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

          {tab === 'video_transcript' && !unavailableMeta && activeItem && storedNotes && (
            <div className="card-theme card-3d rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-2 shadow-sm min-w-0">
              <h3 className="font-display text-base sm:type-h3 font-bold text-slate-900 dark:text-white">
                Study Notes
              </h3>
              <div className="max-h-[420px] overflow-y-auto pr-1">
                <FormattedProse content={storedNotes} />
              </div>
            </div>
          )}

          {tab === 'video_transcript' && !unavailableMeta && activeItem && (
            <button
              type="button"
              onClick={() => setTab('qa')}
              className="section-banner card-3d flex w-full min-h-[44px] items-center gap-3 rounded-3xl p-4 text-left cursor-pointer"
            >
              <span className="icon-tile-3d flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                <HelpCircle className="h-5 w-5 text-white" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-base font-bold text-white">
                  {importantQaLanguage === 'tamil' ? 'முக்கியமான கேள்விகள்' : 'Important Questions'}
                </span>
                <span className="block text-xs text-white/85">
                  {importantQaLanguage === 'tamil'
                    ? '1 / 2 / 5 / 16 மதிப்பெண் கேள்வி–விடைகள் · PDF பதிவிறக்கம்'
                    : '1 / 2 / 5 / 16-mark questions & answers · English / தமிழ் · PDF download'}
                </span>
              </span>
              <span className="shrink-0 rounded-xl bg-white/20 px-3 py-2 text-xs font-bold text-white">
                {importantQaLanguage === 'tamil' ? 'திற' : 'Open'}
              </span>
            </button>
          )}

          {/* 2. MIND MAP TAB */}
          {tab === 'mindmap' && activeItem && (
            <div className="card-theme card-3d rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Mind Map
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Main topic, branches, subtopics, definitions &amp; examples extracted from the video ({detectedLangInfo?.languageLabel || 'Original Language'}).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                {qaMindMap && (
                  <div className="inline-flex rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-slate-950 p-1" role="group" aria-label="Mind map source">
                    {([['qa', 'From Important Q&A'], ['transcript', 'From Transcript']] as const).map(([src, label]) => (
                      <button key={src} type="button" aria-pressed={diagramSource === src} onClick={() => setDiagramSource(src)}
                        className={`min-h-[44px] rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer ${diagramSource === src ? 'btn-theme text-white' : 'text-slate-700 dark:text-slate-200'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  disabled={mmLoading}
                  onClick={() =>
                    generateMindMapForItem(activeItem, activeItem.language, detectedLangInfo?.languageLabel)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-3.5 py-2 min-h-[44px] text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {mmLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  {storedMindMap ? 'Regenerate' : 'Generate Mind Map'}
                </button>
                </div>
              </div>

              {mmLoading && !shownMindMap ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin theme-accent-text" />
                  <span>Building Mind Map from transcript...</span>
                </div>
              ) : shownMindMap ? (
                <div className="overflow-x-auto max-w-full min-w-0"><MindMapView data={shownMindMap} svgRef={mindMapSvgRef} svgId="youtube-mindmap-svg" /></div>
              ) : (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Click Generate Mind Map to build a visual concept tree from this video.
                </p>
              )}
            </div>
          )}

          {/* 3. FLOWCHART TAB */}
          {tab === 'flowchart' && activeItem && (
            <div className="card-theme card-3d rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Flowchart
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Start, Process, Decision, and End flow built strictly from sequential video steps.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                {qaFlowchart && (
                  <div className="inline-flex rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-slate-950 p-1" role="group" aria-label="Flowchart source">
                    {([['qa', 'From Important Q&A'], ['transcript', 'From Transcript']] as const).map(([src, label]) => (
                      <button key={src} type="button" aria-pressed={diagramSource === src} onClick={() => setDiagramSource(src)}
                        className={`min-h-[44px] rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer ${diagramSource === src ? 'btn-theme text-white' : 'text-slate-700 dark:text-slate-200'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  disabled={fcLoading}
                  onClick={() =>
                    generateFlowchartForItem(activeItem, activeItem.language, detectedLangInfo?.languageLabel)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-3.5 py-2 min-h-[44px] text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {fcLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  {storedFlowchart ? 'Regenerate' : 'Generate Flowchart'}
                </button>
                </div>
              </div>

              {fcLoading && !shownFlowchart ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin theme-accent-text" />
                  <span>Analyzing transcript for process steps...</span>
                </div>
              ) : shownFlowchart ? (
                shownFlowchart.isProcedural === false || shownFlowchart.nodes.length === 0 ? (
                  <div className="rounded-2xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] p-6 text-center space-y-2">
                    <GitBranch className="w-8 h-8 mx-auto theme-accent-text" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      No Process or Workflow Detected
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
                      {shownFlowchart.notProceduralReason ||
                        'This video transcript does not explain a step-by-step process or workflow, so a flowchart is not generated. Use Mind Map and Questions & Answers to study this topic.'}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto max-w-full min-w-0"><FlowchartView data={shownFlowchart} svgRef={flowchartSvgRef} svgId="youtube-flowchart-svg" /></div>
                )
              ) : (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Click Generate Flowchart to analyze workflow steps in this transcript.
                </p>
              )}
            </div>
          )}

          {/* 4. IMPORTANT QUESTIONS TAB (1/2/5/16 MARKS) */}
          {tab === 'qa' && activeItem && (
            <div className="card-theme card-3d rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-5 shadow-sm min-w-0">
              <ImportantQASection
                item={activeItem}
                notes={storedNotes}
                language={importantQaLanguage}
                onLanguageChange={setImportantQaLanguage}
                onSeek={handleJumpToTimestamp}
                notify={notify}
                onPersist={async (qaSet, itemId) => {
                  const base = activeItemRef.current?.id === itemId ? activeItemRef.current : activeItem;
                  if (base.id !== itemId) return;
                  await mergeAndSaveNotes(base, [
                    {
                      key: IMPORTANT_QA_KEY(qaSet.language),
                      content: JSON.stringify(qaSet),
                      source: qaSet.source === 'ai' ? 'ai' : 'local_fallback',
                    },
                  ]);
                }}
              />
              <details className="rounded-2xl border border-rose-100 dark:border-rose-500/20 bg-rose-50/40 dark:bg-slate-950/40 p-3.5 sm:p-4">
                <summary className="min-h-[44px] cursor-pointer font-display text-sm font-bold text-slate-900 dark:text-white">
                  More: Google-Verified Answers
                </summary>
                <div className="space-y-5 pt-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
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
                    className="inline-flex items-center gap-1.5 rounded-xl btn-theme px-3.5 py-2 min-h-[44px] text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {exportingCombinedQa ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                    Download Q&amp;A PDF
                  </button>
                  <button
                    type="button"
                    disabled={qaLoading || storedQuestions.length === 0}
                    onClick={() => exportQATxt(activeItem.title, storedQuestions, storedAnswers)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-3 py-2 min-h-[44px] text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer disabled:opacity-50"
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-3 py-2 min-h-[44px] text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {qaLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    Regenerate Q&amp;A
                  </button>
                </div>
              </div>

              {/* Mark Selector Bar (1, 2, 5, 13, 16 Marks) */}
              <div className="rounded-2xl border border-[color:var(--accent)] dark:border-slate-800 bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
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
                    className="inline-flex items-center gap-1.5 rounded-xl btn-theme px-3.5 py-2 min-h-[44px] text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-50"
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
                        className={`rounded-xl px-3.5 py-1.5 min-h-[44px] inline-flex items-center text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'btn-theme text-white shadow-sm'
                            : 'border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 bg-white dark:bg-slate-900 theme-accent-text dark:text-slate-200 hover:bg-[color:var(--accent-soft)] dark:'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean View Filter */}
              <div className="inline-flex rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 p-0.5 bg-[color:var(--accent-soft)] dark:bg-slate-950">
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
                    className={`rounded-lg px-3 py-1.5 min-h-[44px] text-xs font-semibold cursor-pointer ${
                      qaFilter === opt.id
                        ? 'btn-theme text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {qaLoading && storedQuestions.length === 0 ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin theme-accent-text" />
                  <span>Generating {selectedMarks}-mark exam answers &amp; checking Google references...</span>
                </div>
              ) : storedQuestions.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No questions generated yet. Click Regenerate Q&amp;A to build questions from the transcript.
                </p>
              ) : (
                <div className={`grid gap-6 min-w-0 ${qaFilter === 'separated' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
                  {/* QUESTIONS LIST */}
                  {(qaFilter === 'separated' || qaFilter === 'questions') && (
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-bold uppercase tracking-wider theme-accent-text">
                        Questions
                      </h3>
                      <div className="space-y-3">
                        {storedQuestions.map((q) => (
                          <div
                            key={`q_${q.number}`}
                            className="rounded-xl border border-[color:var(--accent)] dark:border-slate-800 bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] p-4 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                <span className="rounded-md bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] px-2 py-0.5 theme-accent-text">
                                  Q{q.number}
                                </span>
                                {q.topic && (
                                  <span className="text-slate-600 dark:text-slate-300">{q.topic}</span>
                                )}
                                {typeof q.timestampSec === 'number' && (
                                  <button
                                    type="button"
                                    onClick={() => handleJumpToTimestamp(q.timestampSec!)}
                                    className="font-mono theme-accent-text hover:underline cursor-pointer"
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
                                className="inline-flex items-center gap-1 rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-2.5 py-1 min-h-[44px] text-[11px] font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] cursor-pointer disabled:opacity-50"
                              >
                                {answeringQuestionNum === q.number ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3 h-3" />
                                )}
                                {selectedMarks}M Answer
                              </button>
                            </div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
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
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-600/40 bg-white dark:bg-slate-900 px-2.5 py-1 min-h-[44px] text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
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
                                <FormattedProse content={a.answer} />
                              </div>

                              {a.explanation && (
                                <div className="rounded-lg bg-white/85 dark:bg-slate-900/70 px-3 py-2">
                                  <p className="font-bold theme-accent-text text-xs mb-1">
                                    Simple Step-by-Step Explanation:
                                  </p>
                                  <FormattedProse content={a.explanation} compact />
                                </div>
                              )}

                              {(a.videoBasis || a.verifiedAdditions || a.corrections) && (
                                <div className="grid gap-2 text-xs">
                                  {a.videoBasis && (
                                    <div className="rounded-lg border border-[color:var(--accent)] dark:border-slate-800 bg-white/80 dark:bg-slate-900/50 px-3 py-2 text-slate-600 dark:text-slate-300">
                                      <span className="font-bold text-slate-900 dark:text-white mr-1">
                                        What the Video Says:
                                      </span>
                                      <FormattedProse content={a.videoBasis} compact className="mt-1" />
                                    </div>
                                  )}
                                  {a.verifiedAdditions && (
                                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/50 bg-white/80 dark:bg-slate-900/50 px-3 py-2 text-emerald-900 dark:text-emerald-200">
                                      <span className="font-bold mr-1">Verified Additions:</span>
                                      <FormattedProse content={a.verifiedAdditions} compact className="mt-1" />
                                    </div>
                                  )}
                                  {a.corrections && (
                                    <div className="rounded-lg border border-amber-200 dark:border-amber-700/50 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-amber-900 dark:text-amber-200">
                                      <span className="font-bold mr-1">Corrections / Clarifications:</span>
                                      <FormattedProse content={a.corrections} compact className="mt-1" />
                                    </div>
                                  )}
                                </div>
                              )}

                              {a.diagramOrComparison && (
                                <div className="rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-slate-700 bg-slate-950/95 text-rose-100 p-3 text-xs font-mono whitespace-pre-wrap overflow-x-auto">
                                  <p className="text-[10px] font-sans font-bold uppercase tracking-wider text-rose-300 mb-1">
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
                                          className="inline-flex items-center gap-1 theme-accent-text hover:underline break-all"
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
                                      className="rounded-md border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-[color:var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium theme-accent-text"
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
              </details>
            </div>
          )}
        </section>
      ) : (
        /* Clean Link-Only Empty State */
        <section className="card-theme card-3d rounded-2xl border border-white/90 dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white dark:bg-slate-900 p-8 sm:p-10 text-center space-y-3 shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-2xl glass-droplet flex items-center justify-center theme-accent-text">
            <Play className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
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
