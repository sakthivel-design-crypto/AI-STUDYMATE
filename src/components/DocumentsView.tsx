import React, { useEffect, useRef, useState } from 'react';
import { SectionScene } from './SectionScene';
import {
  Check,
  Copy,
  Download,
  FileText,
  FileUp,
  GitBranch,
  Lock,
  MessageSquare,
  Network,
  Printer,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AnswerStyle, LanguageOption, StudyDocument, SummaryMode } from '../types';
import { processPdfFile, type ExtractionProgress } from '../utils/pdfExtractor';
import {
  buildLocalExtractiveSummary,
  chunkPages,
  formatFileSize,
  rankChunksForQuery,
} from '../utils/pdfUtils';
import {
  AiServiceError,
  requestDocumentChat,
  streamAiText,
} from '../services/aiClient';
import { FormattedProse } from './FormattedProse';
import { VisualStudioModal } from './VisualStudioModal';
import { NoteStudyActions } from './NoteStudyActions';

const SUMMARY_MODES: Array<{ id: SummaryMode; label: string }> = [
  { id: 'quick', label: 'Quick Summary' },
  { id: 'short', label: 'Short Summary' },
  { id: 'detailed', label: 'Detailed Summary' },
  { id: 'chapter', label: 'Chapter-wise' },
  { id: 'topic', label: 'Topic-wise' },
  { id: 'exam', label: 'Exam Prep Notes' },
  { id: 'points', label: 'Important Points' },
  { id: 'definitions', label: 'Key Definitions' },
  { id: 'pros_cons', label: 'Advantages & Disadvantages' },
  { id: 'formulas', label: 'Important Formulas' },
  { id: 'conclusion', label: 'Conclusion' },
  { id: 'revision', label: 'Revision Notes' },
];

const LANGUAGES: Array<{ id: LanguageOption; label: string }> = [
  { id: 'english', label: 'English' },
  { id: 'tamil', label: 'தமிழ் (Tamil)' },
  { id: 'simple_english', label: 'Simple English' },
];

export const DocumentsView: React.FC = () => {
  const {
    user,
    documents,
    activeDocId,
    setActiveDocId,
    activeDocTab,
    setActiveDocTab,
    addDocument,
    deleteDocument,
    saveSummaryForDoc,
    appendChatMessage,
    preferredLanguage,
    setPreferredLanguage,
    openAuthModal,
    pendingChatQuestion,
    clearPendingChatQuestion,
    notify,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<ExtractionProgress | null>(null);
  const [uploadError, setUploadError] = useState('');

  const [summaryMode, setSummaryMode] = useState<SummaryMode>('quick');
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [summaryStage, setSummaryStage] = useState<string>('');
  const [summaryDraft, setSummaryDraft] = useState<string>('');
  const [summaryError, setSummaryError] = useState<{ code: string; message: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const summaryAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => summaryAbortRef.current?.abort(), []);

  const [chatInput, setChatInput] = useState('');
  const [answerStyle, setAnswerStyle] = useState<AnswerStyle>('detailed');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState('');
  const [visualMode, setVisualMode] = useState<'mindmap' | 'flowchart' | null>(null);

  const activeDoc: StudyDocument | null =
    documents.find((d) => d.id === activeDocId) ?? documents[0] ?? null;

  const summaryKey = `${summaryMode}:${preferredLanguage}`;
  const currentSummary = activeDoc?.summaries[summaryKey] ?? null;

  const stopSummaryStream = () => {
    summaryAbortRef.current?.abort();
    summaryAbortRef.current = null;
    setSummaryBusy(false);
    setSummaryStage('');
    setSummaryDraft('');
  };

  // Auto-generate summary after a new document becomes active if missing
  const generateSummary = async (
    docItem: StudyDocument,
    mode: SummaryMode,
    language: LanguageOption,
    forceRegenerate = false
  ) => {
    const key = `${mode}:${language}`;
    if (!forceRegenerate && docItem.summaries[key]) return;
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;

    setSummaryBusy(true);
    setSummaryStage('Local summary ready — AI improving it…');
    setSummaryDraft('');
    setSummaryError(null);
    // v15 speed: instant local summary first (no waiting), AI result
    // replaces it when it arrives; quota/offline keeps the local one.
    if (!docItem.summaries[key] || docItem.summaries[key].source === 'local_fallback') {
      const instantLocal = buildLocalExtractiveSummary(docItem.fileName, docItem.chunks, mode, language);
      if (instantLocal.trim()) {
        await saveSummaryForDoc(docItem.id, {
          id: `${mode}_${language}`, mode, language,
          content: instantLocal, source: 'local_fallback',
          createdAt: docItem.summaries[key]?.createdAt || new Date().toISOString(),
        });
      }
    }

    const excerptText = docItem.chunks
      .slice(0, 14)
      .map((c) => `[p. ${c.pageStart}] ${c.text}`)
      .join('\n\n')
      .slice(0, 38000);

    try {
      const content = await streamAiText({
        kind: 'pdf_summary',
        mode,
        language,
        title: docItem.fileName,
        text: excerptText,
        signal: controller.signal,
        onDelta: (acc) => {
          setSummaryStage('Streaming summary...');
          setSummaryDraft(acc);
        },
      });
      setSummaryStage('Saving summary...');
      await saveSummaryForDoc(docItem.id, {
        id: `${mode}_${language}`,
        mode,
        language,
        content: content.trim() || 'No summary text was returned.',
        source: 'ai',
        createdAt: docItem.summaries[key]?.createdAt || new Date().toISOString(),
      });
    } catch (err) {
      if ((err as { code?: string })?.code === 'CANCELLED') {
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Unable to generate AI summary right now.';
      const code = err instanceof AiServiceError ? err.code : 'UNAVAILABLE';
      setSummaryError({ code, message });
      // Save honest grounded extractive fallback when quota exhausted / offline / no API key
      const fallback = buildLocalExtractiveSummary(
        docItem.fileName,
        docItem.chunks,
        mode,
        language
      );
      await saveSummaryForDoc(docItem.id, {
        id: `${mode}_${language}`,
        mode,
        language,
        content: fallback.trim() || 'Offline extractive summary unavailable.',
        source: 'local_fallback',
        createdAt: docItem.summaries[key]?.createdAt || new Date().toISOString(),
      });
    } finally {
      if (summaryAbortRef.current === controller) {
        summaryAbortRef.current = null;
      }
      setSummaryBusy(false);
      setSummaryStage('');
      setSummaryDraft('');
    }
  };

  // Run pending chat question after guest signs in and returns to the same document
  useEffect(() => {
    if (user && activeDoc && pendingChatQuestion) {
      const q = pendingChatQuestion;
      clearPendingChatQuestion();
      setActiveDocTab('chat');
      setChatInput(q);
    }
  }, [user, activeDoc, pendingChatQuestion, clearPendingChatQuestion, setActiveDocTab]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError('');
    for (const file of Array.from(fileList)) {
      try {
        const extracted = await processPdfFile(file, setProgress);
        const now = new Date().toISOString();
        const newDoc: StudyDocument = {
          id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ownerId: user?.uid || 'guest',
          contentHash: extracted.contentHash,
          fileName: extracted.fileName,
          fileSize: extracted.fileSize,
          pageCount: extracted.pageCount,
          wordCount: extracted.wordCount,
          isScanned: extracted.isScanned,
          ocrUsed: extracted.ocrUsed,
          subject: 'General',
          status: 'ready',
          previewText: extracted.previewText,
          chunks: extracted.chunks,
          summaries: {},
          messages: [],
          createdAt: now,
          updatedAt: now,
        };
        const result = await addDocument(newDoc);
        if (!result.duplicate) {
          setActiveDocTab('summary');
          // v15: no auto-embedding on upload (burned Gemini quota);
          // lexical retrieval handles document chat locally.
          await generateSummary(result.doc, 'quick', preferredLanguage);
        }
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Failed to process PDF.');
      }
    }
    window.setTimeout(() => setProgress(null), 900);
  };

  const handleLoadSampleGuide = async () => {
    setUploadError('');
    const samplePages = [
      {
        pageNumber: 1,
        text: 'Data Analytics Foundations: Data preprocessing is defined as the structured process of transforming raw, noisy datasets into clean, consistent, analyzable tables prior to statistical modeling. Key steps include removing duplicate records, imputing missing values using mean or median strategies, detecting extreme outliers, and converting categorical variables into numeric representations via one-hot encoding.',
      },
      {
        pageNumber: 2,
        text: 'Feature Scaling and Normalization: Many machine learning algorithms rely on Euclidean distance or gradient descent, making scale consistency essential. Min-Max scaling maps values to the range [0, 1] using x_scaled = (x - x_min) / (x_max - x_min). Z-score standardization centers each column at zero mean and unit variance using z = (x - mean) / std. Advantages of standardization include robustness when new values fall outside training bounds; disadvantages include reduced interpretability of raw units.',
      },
      {
        pageNumber: 3,
        text: 'Exploratory Data Analysis & Visualization: Analysts use histograms to inspect skewness, box plots to highlight interquartile range and outliers, and scatter plots to evaluate correlations between continuous variables. The median is preferred over the mean for skewed distributions because extreme outliers exert minimal pull on the central rank. Hypothesis testing evaluates statistical significance against alpha = 0.05; rejecting a true null hypothesis is a Type I error.',
      },
    ];
    const chunks = chunkPages(samplePages, 1200, 100);
    const fullText = samplePages.map((p) => p.text).join(' ');
    const now = new Date().toISOString();
    const sampleDoc: StudyDocument = {
      id: `doc_sample_da`,
      ownerId: user?.uid || 'guest',
      contentHash: 'sample_data_analytics_v1',
      fileName: 'Data-Analytics-Study-Notes.pdf',
      fileSize: 42860,
      pageCount: 3,
      wordCount: fullText.split(/\s+/).length,
      isScanned: false,
      ocrUsed: false,
      subject: 'Data Analytics',
      status: 'ready',
      previewText: fullText.slice(0, 1400),
      chunks,
      summaries: {},
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    const res = await addDocument(sampleDoc);
    setActiveDocTab('summary');
    if (!res.duplicate) {
      await generateSummary(res.doc, summaryMode, preferredLanguage);
    }
  };

  const handleAskQuestion = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeDoc) return;
    const question = chatInput.trim();
    if (!user) {
      openAuthModal(
        'Unlock AI-powered learning. Sign in to ask questions and explore your documents.',
        { type: 'ask_ai', docId: activeDoc.id, question }
      );
      return;
    }
    if (!question) return;
    setChatError('');
    setChatInput('');
    const userMsg = {
      id: `msg_u_${Date.now()}`,
      role: 'user' as const,
      content: question,
      style: answerStyle,
      createdAt: new Date().toISOString(),
    };
    await appendChatMessage(activeDoc.id, userMsg);
    setChatBusy(true);

    try {
      const relevant = rankChunksForQuery(activeDoc.chunks, question, 4); // lexical only, no quota
      const reply = await requestDocumentChat({
        fileName: activeDoc.fileName,
        question,
        style: answerStyle,
        history: activeDoc.messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        relevantChunks: relevant,
      });
      await appendChatMessage(activeDoc.id, {
        id: `msg_a_${Date.now()}`,
        role: 'assistant',
        content: reply.answer,
        style: answerStyle,
        citations: reply.citations,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      // v15 local fallback: answer from the document text itself so chat
      // still works when AI quota is exhausted.
      const relevant = rankChunksForQuery(activeDoc.chunks, question, 3);
      if (relevant.length) {
        await appendChatMessage(activeDoc.id, {
          id: `msg_a_${Date.now()}`,
          role: 'assistant',
          content:
            '_Local answer (AI limit reached) — from your document:_\n\n' +
            relevant.map((c) => `- ${c.text.slice(0, 420).trim()} (p. ${c.pageStart})`).join('\n'),
          style: answerStyle,
          citations: relevant.map((c) => ({ fileName: activeDoc.fileName, pageStart: c.pageStart, pageEnd: c.pageEnd, excerpt: c.text.slice(0, 240) })),
          createdAt: new Date().toISOString(),
        });
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to answer right now.';
        setChatError(msg);
      }
    } finally {
      setChatBusy(false);
    }
  };

  const handleCopySummary = async () => {
    if (!currentSummary) return;
    await navigator.clipboard.writeText(currentSummary.content);
    setCopied(true);
    notify('Summary copied to clipboard.', 'success');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSummary = () => {
    if (!currentSummary || !activeDoc) return;
    const blob = new Blob(
      [`# ${activeDoc.fileName} — ${summaryMode} (${preferredLanguage})\n\n${currentSummary.content}`],
      { type: 'text/markdown;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDoc.fileName.replace(/\.[^.]+$/, '')}-${summaryMode}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="section-banner card-3d rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <SectionScene view="documents" />
        <div>
          <h1 className="type-h1 font-display font-bold text-white">
            Document Workspace
          </h1>
          <p className="mt-1.5 type-body text-white/85">
            Upload any educational PDF for page-aware extraction, 12-mode summaries, and cited Q&amp;A.
          </p>
        </div>
        <button
          type="button"
          onClick={handleLoadSampleGuide}
          className="no-print self-start sm:self-auto min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          Load Sample Study Guide
        </button>
      </div>

      {/* Upload Dropzone */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`no-print rounded-2xl border-2 border-dashed p-7 sm:p-9 text-center transition-colors ${
          dragging
            ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)]'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.md,application/pdf,text/plain"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="mx-auto w-12 h-12 rounded-2xl icon-tile-3d flex items-center justify-center">
          <FileUp className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="font-display mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
          Drop one or more PDFs here
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Supports textbooks, research papers, lecture notes, and scanned PDFs (OCR fallback) · Max 25 MB each
        </p>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-xl btn-theme px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          Browse PDF Files
        </button>

        {progress && (
          <div className="mt-5 max-w-md mx-auto text-left">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 mb-1.5">
              <span>{progress.message}</span>
              <span className="font-mono tabular-nums">{progress.percent}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full progress-theme transition-all duration-300"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}

        {uploadError && (
          <p role="alert" className="mt-4 text-xs font-medium text-red-600 dark:text-red-400">
            {uploadError}
          </p>
        )}
      </section>

      {/* Main Split: Library Sidebar + Active Document Panel */}
      {documents.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Document Library */}
          <aside className="no-print lg:col-span-4 space-y-2.5">
            <h2 className="font-display text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
              Library ({documents.length})
            </h2>
            {documents.map((d) => {
              const selected = activeDoc?.id === d.id;
              return (
                <div
                  key={d.id}
                  className={`rounded-2xl border p-4 transition-colors flex items-start justify-between gap-3 ${
                    selected
                      ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveDocId(d.id)}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 theme-accent-text shrink-0" aria-hidden="true" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {d.fileName}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatFileSize(d.fileSize)} · {d.pageCount} pg · {d.wordCount.toLocaleString()} words
                      {d.ocrUsed ? ' · OCR' : d.isScanned ? ' · Scanned' : ''}
                    </p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${d.fileName}`}
                    onClick={() => deleteDocument(d.id)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </aside>

          {/* Active Document Workspace */}
          {activeDoc && (
            <div className="card-theme lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeDoc.fileName}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {activeDoc.pageCount} pages · {activeDoc.chunks.length} indexed chunks · {formatFileSize(activeDoc.fileSize)}
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  {[
                    { id: 'summary' as const, label: 'Summaries', icon: Sparkles },
                    { id: 'chat' as const, label: 'Ask AI', icon: MessageSquare },
                    { id: 'preview' as const, label: 'Preview', icon: FileText },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeDocTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          if (tab.id === 'chat' && !user) {
                            openAuthModal(
                              'Unlock AI-powered learning. Sign in to ask questions and explore your documents.',
                              { type: 'ask_ai', docId: activeDoc.id }
                            );
                            return;
                          }
                          setActiveDocTab(tab.id);
                        }}
                        className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        {tab.label}
                        {tab.id === 'chat' && !user && (
                          <Lock className="w-3 h-3 opacity-75" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TAB: SUMMARY */}
              {activeDocTab === 'summary' && (
                <div className="p-5 sm:p-6 space-y-5">
                  <div className="no-print flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor="summary-mode" className="sr-only">
                          Summary mode
                        </label>
                        <select
                          id="summary-mode"
                          value={summaryMode}
                          onChange={(e) => {
                            const next = e.target.value as SummaryMode;
                            setSummaryMode(next);
                            generateSummary(activeDoc, next, preferredLanguage);
                          }}
                          className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3.5 pr-9 text-sm font-medium text-slate-900 dark:text-slate-100"
                        >
                          {SUMMARY_MODES.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>

                        <label htmlFor="summary-lang" className="sr-only">
                          Summary language
                        </label>
                        <select
                          id="summary-lang"
                          value={preferredLanguage}
                          onChange={(e) => {
                            const lang = e.target.value as LanguageOption;
                            setPreferredLanguage(lang);
                            generateSummary(activeDoc, summaryMode, lang);
                          }}
                          className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3.5 pr-9 text-sm font-medium text-slate-900 dark:text-slate-100"
                        >
                          {LANGUAGES.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {summaryBusy ? (
                          <button
                            type="button"
                            onClick={stopSummaryStream}
                            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#E63946] px-3 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
                          >
                            <Square className="w-3 h-3" aria-hidden="true" />
                            Stop
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => generateSummary(activeDoc, summaryMode, preferredLanguage, true)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                            Regenerate
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!currentSummary}
                          onClick={handleCopySummary}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                          {copied ? 'Copied' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          disabled={!currentSummary}
                          onClick={handleDownloadSummary}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          Download
                        </button>
                        <button
                          type="button"
                          disabled={!currentSummary}
                          onClick={() => window.print()}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                          Print
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisualMode('mindmap')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] px-2.5 text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer"
                        >
                          <Network className="w-3.5 h-3.5" aria-hidden="true" />
                          Mind Map
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisualMode('flowchart')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] px-2.5 text-xs font-semibold theme-accent-text hover:bg-[color:var(--accent-soft)] whitespace-nowrap cursor-pointer"
                        >
                          <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                          Flowchart
                        </button>
                        {activeDoc && (
                          <NoteStudyActions
                            title={activeDoc.fileName.replace(/\.[^.]+$/, '')}
                            text={
                              currentSummary?.content ||
                              activeDoc.chunks.map((c) => c.text).join('\n').slice(0, 14000)
                            }
                            sourceType="document"
                            sourceId={activeDoc.id}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {summaryError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-start justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">
                          {summaryError.code === 'QUOTA_EXHAUSTED'
                            ? 'AI limit mudinjiduchu — Local Summary kaatren (test pannalam)'
                            : 'AI Service Notice — Showing Grounded Local Summary'}
                        </p>
                        <p className="mt-1 opacity-90">{summaryError.message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => generateSummary(activeDoc, summaryMode, preferredLanguage, true)}
                        className="rounded-lg border border-amber-400/70 dark:border-amber-700 bg-white/70 dark:bg-amber-900/40 px-2.5 py-1 text-[11px] font-semibold hover:bg-white cursor-pointer shrink-0"
                      >
                        Retry AI
                      </button>
                    </div>
                  )}

                  <div className="print-only-content rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 min-h-[220px]">
                    {summaryBusy ? (
                      summaryDraft ? (
                        <div className="space-y-3">
                          <div className="flex items-center gap-2 text-xs theme-accent-text font-semibold">
                            <Sparkles className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
                            <span>{summaryStage || 'Streaming summary...'}</span>
                          </div>
                          <FormattedProse content={summaryDraft} />
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-xs font-medium theme-accent-text">
                            {summaryStage || 'Connecting to AI...'}
                          </p>
                          <div className="space-y-3 animate-pulse">
                            <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                            <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-800" />
                            <div className="h-4 w-5/6 rounded bg-slate-200 dark:bg-slate-800" />
                            <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                          </div>
                        </div>
                      )
                    ) : currentSummary ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            {SUMMARY_MODES.find((m) => m.id === currentSummary.mode)?.label} ·{' '}
                            {LANGUAGES.find((l) => l.id === currentSummary.language)?.label}
                          </span>
                          <span>
                            {currentSummary.source === 'ai' ? 'AI-generated from PDF' : 'Local summary (AI limit)'}
                          </span>
                        </div>
                        <FormattedProse content={currentSummary.content} />
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-10 text-center">
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          No summary saved for this mode and language yet.
                        </p>
                        <button
                          type="button"
                          onClick={() => generateSummary(activeDoc, summaryMode, preferredLanguage)}
                          className="mt-4 min-h-[44px] rounded-xl btn-theme px-5 py-2 text-xs font-semibold text-white"
                        >
                          Generate Summary
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB: AI Q&A CHAT */}
              {activeDocTab === 'chat' && (
                <div className="flex flex-col h-[520px]">
                  <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/60">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Explanation style
                    </span>
                    <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5">
                      {(['simple', 'detailed', 'exam'] as AnswerStyle[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setAnswerStyle(st)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                            answerStyle === st
                              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {st === 'exam' ? 'Exam' : st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {activeDoc.messages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center px-4">
                        <MessageSquare className="w-8 h-8 theme-accent-text mb-3" aria-hidden="true" />
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Ask anything about {activeDoc.fileName}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                          Answers cite exact page numbers and quote the supporting excerpt directly from your document.
                        </p>
                      </div>
                    ) : (
                      activeDoc.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                              m.role === 'user'
                                ? 'btn-theme text-white'
                                : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {m.role === 'assistant' ? (
                              <FormattedProse content={m.content} />
                            ) : (
                              m.content
                            )}
                          </div>
                          {m.citations && m.citations.length > 0 && (
                            <div className="mt-2 max-w-[88%] space-y-1.5">
                              {m.citations.map((cit, idx) => (
                                <div
                                  key={idx}
                                  className="card-theme card-3d rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-600 dark:text-slate-400"
                                >
                                  <p className="font-medium text-slate-800 dark:text-slate-200 font-mono">
                                    {cit.fileName} · p. {cit.pageStart}
                                    {cit.pageEnd > cit.pageStart ? `-${cit.pageEnd}` : ''}
                                  </p>
                                  <p className="mt-0.5 line-clamp-2">{cit.excerpt}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                    {chatBusy && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Searching relevant pages and drafting answer…
                      </p>
                    )}
                    {chatError && (
                      <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                        {chatError}
                      </p>
                    )}
                  </div>

                  <form
                    onSubmit={handleAskQuestion}
                    className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] lg:bottom-4 z-30 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/97 dark:bg-slate-900/97 shadow-[0_-8px_30px_rgba(15,23,42,0.16)] p-3 flex items-center gap-2"
                  >
                    <label htmlFor="doc-chat-input" className="sr-only">
                      Ask a question about this document
                    </label>
                    <input
                      id="doc-chat-input"
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="e.g., What is data preprocessing?"
                      className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
                    />
                    <button
                      type="submit"
                      disabled={chatBusy}
                      aria-label="Send question"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl btn-theme text-white transition-colors disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              )}

              {/* TAB: PREVIEW */}
              {activeDocTab === 'preview' && (
                <div className="p-5 sm:p-6 space-y-4 max-h-[520px] overflow-y-auto">
                  {activeDoc.chunks.map((c) => (
                    <article
                      key={c.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4"
                    >
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                        Page {c.pageStart}
                        {c.pageEnd > c.pageStart ? `–${c.pageEnd}` : ''} · Chunk {c.index + 1}
                      </p>
                      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                        {c.text}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="empty-state card-theme card-3d rounded-3xl p-8 text-center sm:p-10">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Your document library is empty
          </p>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Upload a PDF above or click &ldquo;Load Sample Study Guide&rdquo; to explore multi-mode summaries and page-cited AI Q&amp;A.
          </p>
        </div>
      )}

      {activeDoc && visualMode && (
        <VisualStudioModal
          open={Boolean(visualMode)}
          onClose={() => setVisualMode(null)}
          title={activeDoc.fileName.replace(/\.[^.]+$/, '')}
          sourceText={
            currentSummary?.content ||
            activeDoc.chunks.slice(0, 12).map((c) => c.text).join('\n\n')
          }
          language={preferredLanguage}
          initialMode={visualMode}
        />
      )}
    </div>
  );
};
