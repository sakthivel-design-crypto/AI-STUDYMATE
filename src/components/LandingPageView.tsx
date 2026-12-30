import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileDown,
  FileText,
  GitBranch,
  GraduationCap,
  HelpCircle,
  Layers,
  Menu,
  MessageSquareText,
  Network,
  Play,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppView } from '../types';
import heroSystemImg from '../assets/images/landing_hero_3d_system_1798639500706.jpg';
import smartPdfImg from '../assets/images/landing_smart_pdf_3d_1798639502032.jpg';
import aiTutorImg from '../assets/images/landing_ai_tutor_3d_1798639502153.jpg';
import visualDiagramsImg from '../assets/images/landing_visual_diagrams_3d_1798639502562.jpg';

type ShowcaseTabId =
  | 'dashboard'
  | 'pdf'
  | 'youtube'
  | 'tutor'
  | 'mindmap'
  | 'quiz'
  | 'teacher';

type InfoDialogKey = 'about' | 'contact' | 'privacy' | 'terms' | null;

const SHOWCASE_TABS: Array<{
  id: ShowcaseTabId;
  label: string;
  targetView: AppView;
  ctaLabel: string;
  path: string;
  summary: string;
}> = [
  {
    id: 'dashboard',
    label: 'Student Dashboard',
    targetView: 'dashboard',
    ctaLabel: 'Open Dashboard',
    path: 'studymate.app/#/dashboard',
    summary: 'Track daily study goals, XP progression, quiz accuracy, upcoming assignment deadlines, and weak-topic focus areas.',
  },
  {
    id: 'pdf',
    label: 'PDF Workspace',
    targetView: 'documents',
    ctaLabel: 'Open My Documents',
    path: 'studymate.app/#/documents',
    summary: 'Upload digital or scanned PDFs with client-side extraction and OCR, generate multi-format summaries, and ask page-cited questions.',
  },
  {
    id: 'youtube',
    label: 'YouTube Learning',
    targetView: 'youtube',
    ctaLabel: 'Open YouTube Studio',
    path: 'studymate.app/#/youtube',
    summary: 'Extract verbatim timestamped transcripts, export clean PDF/TXT sheets, and generate separate Q&A, Easy Learning notes, mind maps, and flowcharts.',
  },
  {
    id: 'tutor',
    label: 'AI Tutor',
    targetView: 'tutor',
    ctaLabel: 'Open AI Tutor',
    path: 'studymate.app/#/tutor',
    summary: 'Stream context-aware explanations tailored to Beginner, Simple, Step-by-Step, or Exam modes in English, Simple English, or Tamil.',
  },
  {
    id: 'mindmap',
    label: 'Mind Map Engine',
    targetView: 'youtube',
    ctaLabel: 'Try Visual Studio',
    path: 'studymate.app/#/youtube',
    summary: 'Inspect interactive node hierarchies and concept flowcharts with zoom, pan, branch regeneration, and crisp PNG or PDF export.',
  },
  {
    id: 'quiz',
    label: 'Quiz Interface',
    targetView: 'quizzes',
    ctaLabel: 'Start Practice Quiz',
    path: 'studymate.app/#/quizzes',
    summary: 'Practice MCQs, True/False, Fill-in-the-Blank, Match-the-Following, and Numerical problems with detailed explanations and streak XP.',
  },
  {
    id: 'teacher',
    label: 'Teacher Portal',
    targetView: 'teacher',
    ctaLabel: 'Open Teacher Portal',
    path: 'studymate.app/#/teacher',
    summary: 'Create classes with join codes, publish assignments, upload official answer keys, and review AI-assisted subjective evaluations before release.',
  },
];

const YOUTUBE_WORKFLOW_STEPS = [
  { id: 'url', title: 'YouTube URL', detail: 'Paste any watch, youtu.be, Shorts, embed, or live link, or import .txt/.srt/.vtt captions.' },
  { id: 'transcript', title: 'Original Transcript', detail: 'Verbatim timestamped captions preserved accurately without rewriting or distortion.' },
  { id: 'fulltext', title: 'Full Text', detail: 'Clean paragraph formatting with search and instant selectable-text PDF or TXT download.' },
  { id: 'qa', title: 'Questions & Answers', detail: 'Separate exam question papers (1m, 2m, 5m, 10m, MCQ) mapped 1:1 to a dedicated Answers Key.' },
  { id: 'mindmap', title: 'Mind Map', detail: 'Interactive branch hierarchy with zoom, pan, expand/collapse, and PNG/PDF export.' },
  { id: 'flowchart', title: 'Flowchart', detail: 'Sequential workflows and process diagrams with inline node editing and suitability checks.' },
  { id: 'quiz', title: 'Quiz', detail: 'Launch an adaptive practice session directly seeded from the lecture transcript.' },
];

const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Upload a document or submit a lecture video',
    description: 'Drop digital or scanned PDFs into My Documents, or paste any YouTube lecture URL or subtitle file into YouTube Learning.',
    outputLabel: 'Text & Timestamps Indexed',
  },
  {
    number: '02',
    title: 'AI extracts and organizes learning content',
    description: 'AI StudyMate chunks pages cleanly, preserves verbatim transcripts, and prepares structured topic outlines without altering source facts.',
    outputLabel: 'Structured Source Chunks',
  },
  {
    number: '03',
    title: 'Generate summaries, questions, answers and visual diagrams',
    description: 'Stream multi-format notes, English or Tamil explanations, separate exam Q&A sheets, mind maps, flowcharts, and flashcards.',
    outputLabel: 'Study Materials & PDFs',
  },
  {
    number: '04',
    title: 'Practice, revise and track your progress',
    description: 'Complete adaptive quizzes, review spaced-repetition flashcards, submit assignments, and monitor real mastery across analytics.',
    outputLabel: 'Accuracy & Mastery Tracking',
  },
];

const EXPERIENCE_MODES = [
  {
    id: 'pdf_arch',
    label: 'PDF Source Pipeline',
    headline: 'Chunked page indexing with instant citation trace',
    metrics: [
      { key: 'Formats', value: 'Digital PDF + Scanned OCR' },
      { key: 'Summary Views', value: '12 Structured Modes' },
      { key: 'Verification', value: 'Page-Number Citations' },
    ],
    previewLines: [
      'Chunk #04 [pp. 12–14] · Semantic + lexical match',
      'Summary: Detailed / Exam / Formulas / Revision',
      'Grounded Chat: Answers cite exact document pages',
    ],
  },
  {
    id: 'yt_engine',
    label: 'Lecture Engine',
    headline: 'Verbatim transcript separation from study outputs',
    metrics: [
      { key: 'Extraction', value: 'XML / SRV3 / json3 + Fallback' },
      { key: 'Exports', value: 'Selectable PDF · TXT · Print' },
      { key: 'Q&A Isolation', value: '1:1 Mapped Exam Key' },
    ],
    previewLines: [
      '[01:14] Speaker preserved verbatim without rewriting',
      'Easy Learning: Simple English · தமிழ் · Revision',
      'Back Navigation: Answers → Questions → Transcript',
    ],
  },
  {
    id: 'eval_matrix',
    label: 'Assessment Matrix',
    headline: 'Teacher-approved AI grading with rubric transparency',
    metrics: [
      { key: 'Question Types', value: '6 Interactive Formats' },
      { key: 'Scheduling', value: 'SM-2 Spaced Repetition' },
      { key: 'Grading Control', value: 'Teacher Confidence Review' },
    ],
    previewLines: [
      'Objective items scored deterministically on submission',
      'Subjective items matched against official answer keys',
      'Teachers inspect, override marks, and release feedback',
    ],
  },
];

export const LandingPageView: React.FC = () => {
  const { authReady, user, setView, openAuthModal } = useApp();
  const hasSession = authReady && Boolean(user);
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeShowcase, setActiveShowcase] = useState<ShowcaseTabId>('dashboard');
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(1);
  const [activeExpIdx, setActiveExpIdx] = useState(0);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [infoDialog, setInfoDialog] = useState<InfoDialogKey>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSignIn = () => {
    setMobileMenuOpen(false);
    if (hasSession) {
      setView('dashboard');
      return;
    }
    openAuthModal(
      'Sign in to sync documents, lecture transcripts, notes, and assessments across devices.',
      undefined,
      'login'
    );
  };

  const handleGetStarted = () => {
    setMobileMenuOpen(false);
    if (hasSession) {
      setView('dashboard');
      return;
    }
    openAuthModal(
      'Create your free AI StudyMate account to save PDFs, YouTube transcripts, flashcards, and progress.',
      undefined,
      'signup'
    );
  };

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 5).toFixed(2)),
      ry: Number((nx * 6).toFixed(2)),
    });
  };

  const currentShowcase =
    SHOWCASE_TABS.find((t) => t.id === activeShowcase) || SHOWCASE_TABS[0];
  const currentExp = EXPERIENCE_MODES[activeExpIdx];

  return (
    <div className="min-h-screen bg-[#F8FCFF] dark:bg-[#082032] text-[#123B56] dark:text-[#EDF8FE] selection:bg-[#75CFF0]/40 overflow-x-clip">
      {/* Subtle architectural background glow (no cartoonish droplets) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 left-1/4 w-[48rem] h-[34rem] rounded-full bg-[#75CFF0]/22 dark:bg-[#36B9E8]/12 blur-3xl" />
        <div className="absolute top-[32rem] -right-32 w-[38rem] h-[32rem] rounded-full bg-[#B7E8F8]/32 dark:bg-[#0D78AD]/16 blur-3xl" />
      </div>

      {/* SECTION 3: FLOATING STICKY GLASS NAVIGATION BAR */}
      <header className="sticky top-0 z-40 px-4 sm:px-6 pt-3 sm:pt-4">
        <div
          className={`mx-auto max-w-7xl rounded-2xl transition-all duration-200 ${
            scrolled
              ? 'border border-white/95 dark:border-[#75CFF0]/25 bg-white/86 dark:bg-[#0B263C]/88 backdrop-blur-xl shadow-[0_14px_34px_-16px_rgba(18,59,86,0.22)]'
              : 'border border-white/80 dark:border-[#75CFF0]/15 bg-white/65 dark:bg-[#0B263C]/65 backdrop-blur-md'
          }`}
        >
          <div className="flex h-14 sm:h-16 items-center justify-between gap-6 px-4 sm:px-6">
            {/* Left: Brand Logo + Name */}
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D78AD] rounded-xl"
            >
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#36B9E8] via-[#0D78AD] to-[#123B56] flex items-center justify-center text-white shadow-sm">
                <GraduationCap className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#123B56] dark:text-white whitespace-nowrap shrink-0">
                AI StudyMate
              </span>
            </button>

            {/* Centre: 5 Navigation Links */}
            <nav
              aria-label="Primary landing navigation"
              className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#2E526D] dark:text-slate-300"
            >
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="hover:text-[#0D78AD] dark:hover:text-[#75CFF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Features
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('how-it-works')}
                className="hover:text-[#0D78AD] dark:hover:text-[#75CFF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('youtube-learning')}
                className="hover:text-[#0D78AD] dark:hover:text-[#75CFF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                YouTube Learning
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('for-students')}
                className="hover:text-[#0D78AD] dark:hover:text-[#75CFF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                For Students
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('for-teachers')}
                className="hover:text-[#0D78AD] dark:hover:text-[#75CFF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                For Teachers
              </button>
            </nav>

            {/* Right: Sign In + Get Started */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleSignIn}
                className="hidden sm:inline-flex min-h-[38px] items-center justify-center rounded-xl px-3.5 text-sm font-semibold text-[#123B56] dark:text-slate-200 hover:bg-[#DFF5FF]/70 dark:hover:bg-[#123B56] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {hasSession ? 'Dashboard' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={handleGetStarted}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                {hasSession ? 'Open App' : 'Get Started'}
              </button>
              <button
                type="button"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 text-[#123B56] dark:text-white cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="lg:hidden border-t border-[#DFF5FF] dark:border-[#75CFF0]/20 px-4 py-3 space-y-1.5">
              {[
                { label: 'Features', id: 'features' },
                { label: 'How It Works', id: 'how-it-works' },
                { label: 'YouTube Learning', id: 'youtube-learning' },
                { label: 'For Students', id: 'for-students' },
                { label: 'For Teachers', id: 'for-teachers' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="w-full min-h-[42px] text-left rounded-xl px-3 py-2 text-sm font-medium text-[#123B56] dark:text-slate-100 hover:bg-[#DFF5FF]/70 dark:hover:bg-[#123B56] cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="flex-1 min-h-[42px] rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 text-sm font-semibold text-[#123B56] dark:text-white cursor-pointer"
                >
                  {hasSession ? 'Dashboard' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={handleGetStarted}
                  className="flex-1 min-h-[42px] rounded-xl bg-blue-600 text-sm font-semibold text-white cursor-pointer"
                >
                  {hasSession ? 'Open App' : 'Get Started'}
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* SECTION 4: HERO SECTION – MAIN 3D EXPERIENCE */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-12 pb-16 sm:pt-20 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs sm:text-sm font-semibold text-[#0D78AD] dark:text-[#75CFF0] tracking-tight mb-4">
              Intelligent Learning &amp; Assessment Platform
            </p>
            <h1 className="font-display text-[clamp(2.45rem,4.5vw,4rem)] font-bold tracking-[-0.025em] text-[#123B56] dark:text-white leading-[1.06]">
              Learn Anything.
              <br />
              Understand Everything.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#2E526D] dark:text-slate-300 leading-relaxed max-w-xl">
              Your intelligent learning companion. Turn PDFs, lecture videos and complex subjects into clear explanations, interactive study materials and personalized learning experiences.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={handleGetStarted}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                {hasSession ? 'Go to Dashboard' : 'Start Learning Free'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white/90 dark:bg-[#0E2F49]/90 px-6 py-3 text-sm font-semibold text-[#123B56] dark:text-white hover:bg-[#DFF5FF]/70 dark:hover:bg-[#123B56] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Features
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-[#DFF5FF] dark:border-[#75CFF0]/15 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#456A84] dark:text-slate-400">
              <span>PDF Summaries &amp; Citations</span>
              <span aria-hidden="true">·</span>
              <span>Verbatim YouTube Transcripts</span>
              <span aria-hidden="true">·</span>
              <span>AI Personal Tutor</span>
              <span aria-hidden="true">·</span>
              <span>Teacher Assessment Portal</span>
            </div>
          </div>

          {/* Right: Lumen-inspired Exploded 3D Educational Knowledge System */}
          <div
            className="lg:col-span-6 perspective-1000 flex items-center"
            onPointerMove={handleHeroPointerMove}
            onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
          >
            <div
              style={{
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="relative w-full h-full min-h-[340px] sm:min-h-[440px] rounded-3xl border border-white/95 dark:border-[#75CFF0]/30 bg-gradient-to-br from-[#FFFFFF] via-[#EDF9FF] to-[#DFF5FF] dark:from-[#0C2B42] dark:via-[#082032] dark:to-[#123B56] p-3 sm:p-4 shadow-[0_36px_80px_-28px_rgba(10,34,57,0.32)] overflow-hidden"
            >
              <div className="relative w-full h-full min-h-[316px] sm:min-h-[408px] rounded-2xl overflow-hidden bg-[#EAF6FD] dark:bg-[#082032]">
                <img
                  src={heroSystemImg}
                  alt="Exploded 3D crystal educational system with floating glass PDF sheets, video frame, connected concept nodes, and central geometric sphere"
                  referrerPolicy="no-referrer"
                  loading="eager"
                  className="w-full h-full object-cover object-center dark:brightness-90 dark:contrast-105"
                />

                {/* Layered architectural captions framed cleanly on the corners */}
                <div className="landing-float-slow hidden sm:flex items-center gap-2.5 absolute top-3.5 left-3.5 rounded-xl border border-white/90 dark:border-[#75CFF0]/30 bg-white/85 dark:bg-[#082032]/85 backdrop-blur-md px-3.5 py-2 shadow-[0_12px_28px_-12px_rgba(18,59,86,0.28)]">
                  <FileText className="w-4 h-4 text-[#0D78AD] dark:text-[#75CFF0] shrink-0" aria-hidden="true" />
                  <div className="text-left">
                    <p className="text-[11px] font-semibold text-[#123B56] dark:text-white leading-tight">PDF &amp; Lecture Core</p>
                    <p className="text-[10px] text-[#456A84] dark:text-slate-300">Source-cited pages &amp; OCR</p>
                  </div>
                </div>

                <div className="hidden sm:flex items-center gap-2.5 absolute top-3.5 right-3.5 rounded-xl border border-white/90 dark:border-[#75CFF0]/30 bg-white/85 dark:bg-[#082032]/85 backdrop-blur-md px-3.5 py-2 shadow-[0_12px_28px_-12px_rgba(18,59,86,0.28)]">
                  <span className="w-1.5 h-4 rounded-full bg-[#E63946] shrink-0" aria-hidden="true" />
                  <div className="text-left">
                    <p className="text-[11px] font-semibold text-[#123B56] dark:text-white leading-tight">3D Video Lecture</p>
                    <p className="text-[10px] text-[#456A84] dark:text-slate-300">Verbatim transcript + PDF</p>
                  </div>
                </div>

                <div className="hidden sm:flex items-center justify-between gap-4 absolute bottom-3.5 inset-x-3.5 rounded-xl border border-white/90 dark:border-[#75CFF0]/30 bg-white/88 dark:bg-[#082032]/88 backdrop-blur-md px-4 py-2.5 shadow-[0_14px_30px_-12px_rgba(18,59,86,0.28)]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Network className="w-4 h-4 text-[#0D78AD] dark:text-[#75CFF0] shrink-0" aria-hidden="true" />
                    <p className="text-xs font-semibold text-[#123B56] dark:text-white truncate">
                      Concept Nodes · Exam Q&amp;A · Adaptive Assessment
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => scrollToSection('showcase')}
                    className="text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Live Preview
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: INTERACTIVE PRODUCT SHOWCASE (MIDNIGHT NAVY BAND) */}
      <section id="showcase" className="bg-[#082032] text-[#EDF8FE] py-16 sm:py-24 border-y border-[#183E5A]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs sm:text-sm font-semibold text-[#75CFF0] mb-2">
                Product Walkthrough
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                Built as one cohesive study and assessment workspace.
              </h2>
            </div>
            <p className="text-sm text-[#B7E8F8]/85 max-w-md">
              Switch between modules to inspect real workflows currently running inside AI StudyMate.
            </p>
          </div>

          {/* 7 Interactive Workspace Tabs */}
          <div
            role="tablist"
            aria-label="Product showcase modules"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {SHOWCASE_TABS.map((t) => {
              const active = activeShowcase === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setActiveShowcase(t.id)}
                  className={`min-h-[40px] rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#36B9E8] text-[#082032] shadow-[0_8px_22px_-6px_rgba(54,185,232,0.55)]'
                      : 'border border-[#1F4B6B] bg-[#0D2B42]/75 text-[#B7E8F8] hover:border-[#75CFF0]/50 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Realistic Browser Mockup */}
          <div className="rounded-2xl border border-[#1F4B6B] bg-[#0B263C] shadow-[0_32px_72px_-24px_rgba(0,0,0,0.65)] overflow-hidden">
            {/* Browser Chrome */}
            <div className="flex items-center justify-between gap-4 border-b border-[#183E5A] bg-[#071B2C] px-4 py-3">
              <div className="flex items-center gap-2 shrink-0" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[#E63946]/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#75CFF0]/60" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#B7E8F8]/50" />
              </div>
              <div className="flex-1 max-w-md rounded-lg border border-[#183E5A] bg-[#0B263C] px-3 py-1 text-center text-[11px] font-mono text-[#B7E8F8]/80 truncate">
                {currentShowcase.path}
              </div>
              <button
                type="button"
                onClick={() => setView(currentShowcase.targetView)}
                className="text-xs font-semibold text-[#75CFF0] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentShowcase.ctaLabel} →
              </button>
            </div>

            {/* Mockup Viewport Content */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Mini App Sidebar */}
              <div className="hidden lg:block lg:col-span-3 border-r border-[#183E5A] bg-[#092134] p-4 space-y-1.5">
                <p className="px-2 pb-1 text-[11px] font-semibold text-[#75CFF0]">AI StudyMate</p>
                {SHOWCASE_TABS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveShowcase(item.id)}
                    className={`w-full text-left rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      activeShowcase === item.id
                        ? 'bg-[#123B56] text-white border border-[#36B9E8]/40'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-[#0D2B42]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Active Module Stage */}
              <div className="lg:col-span-9 p-5 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#183E5A] pb-4">
                  <div className="space-y-1 max-w-xl">
                    <h3 className="font-display text-xl font-bold text-white">
                      {currentShowcase.label}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#B7E8F8]/85 leading-relaxed">
                      {currentShowcase.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setView(currentShowcase.targetView)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {currentShowcase.ctaLabel}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Live Component Preview per Tab */}
                {activeShowcase === 'dashboard' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { label: 'Daily Goal Tracked', val: '35 / 45 min' },
                        { label: 'Quiz Accuracy', val: 'Live %' },
                        { label: 'Documents Indexed', val: 'PDF + Notes' },
                        { label: 'Learning Streak', val: 'Daily Streak' },
                      ].map((k) => (
                        <div key={k.label} className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-3.5">
                          <p className="text-[11px] text-slate-400">{k.label}</p>
                          <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">{k.val}</p>
                        </div>
                      ))}
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-4 space-y-2">
                        <p className="text-xs font-semibold text-white">Weekly XP &amp; Accuracy Trend</p>
                        <div className="flex items-end gap-2 h-20 pt-2">
                          {[38, 62, 54, 78, 68, 90, 74].map((h, idx) => (
                            <div
                              key={idx}
                              style={{ height: `${h}%` }}
                              className="flex-1 rounded-t-md bg-gradient-to-t from-[#0D78AD] to-[#75CFF0]"
                            />
                          ))}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-4 space-y-2">
                        <p className="text-xs font-semibold text-white">Recommendations &amp; Deadlines</p>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          Automatically surfaces weak topics from completed quizzes alongside active class assignments.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activeShowcase === 'pdf' && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-4 space-y-2.5">
                      <p className="text-xs font-semibold text-[#75CFF0]">Extracted Chunks &amp; Summary Modes</p>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        {['Quick', 'Short', 'Detailed', 'Formulas', 'Points', 'Revision'].map((m, i) => (
                          <span
                            key={m}
                            className={`rounded-lg px-2 py-1 text-center font-medium ${
                              i === 2 ? 'bg-[#36B9E8] text-[#082032] font-semibold' : 'bg-[#082032] text-slate-300'
                            }`}
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed pt-1">
                        Every generated summary and chat answer keeps original page citations ([p. 4–5]) and falls back cleanly to extractive text if offline.
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-4 space-y-2">
                      <p className="text-xs font-semibold text-white">Document Q&amp;A with Citations</p>
                      <div className="rounded-lg bg-[#082032] p-2.5 text-xs text-slate-200">
                        Explain the thermodynamic efficiency formula discussed in chapter 3.
                      </div>
                      <div className="rounded-lg border border-[#36B9E8]/35 bg-[#123B56]/70 p-2.5 text-xs text-[#EDF8FE]">
                        Grounded Answer · Source: Lecture_Notes.pdf [p. 14]
                      </div>
                    </div>
                  </div>
                )}

                {activeShowcase === 'youtube' && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">Original Verbatim Transcript</span>
                        <span className="rounded-lg bg-[#36B9E8] px-2.5 py-1 text-[10px] font-bold text-[#082032]">
                          DOWNLOAD FULL TRANSCRIPT PDF
                        </span>
                      </div>
                      <div className="space-y-1.5 text-xs text-slate-300">
                        <p><span className="font-mono text-[#75CFF0]">[00:12]</span> Exact spoken lecture wording preserved verbatim.</p>
                        <p><span className="font-mono text-[#75CFF0]">[01:08]</span> Click any timestamp to seek the embedded player.</p>
                        <p><span className="font-mono text-[#75CFF0]">[02:40]</span> Separate Easy Learning &amp; Save to My Documents.</p>
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-4 space-y-2">
                      <p className="text-xs font-semibold text-[#75CFF0]">Separate Questions &amp; Mapped Answers</p>
                      <div className="rounded-lg bg-[#082032] p-2.5 text-xs text-slate-200">
                        Q1 (2 Marks · [01:08]) · Separate Questions TXT/PDF
                      </div>
                      <div className="rounded-lg bg-[#082032] p-2.5 text-xs text-slate-200">
                        Answer 1 (Mapped 1:1) · Explanation + Keywords + Answers PDF
                      </div>
                    </div>
                  </div>
                )}

                {activeShowcase === 'tutor' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {['Simple', 'Detailed', 'Exam Answer', 'Step-by-Step', 'Revision'].map((m, i) => (
                        <span
                          key={m}
                          className={`rounded-lg px-3 py-1 font-medium ${
                            i === 3 ? 'bg-[#36B9E8] text-[#082032] font-semibold' : 'bg-[#0E2F49] text-slate-300 border border-[#1F4B6B]'
                          }`}
                        >
                          {m}
                        </span>
                      ))}
                      <span className="text-slate-400">· English / Simple English / தமிழ்</span>
                    </div>
                    <div className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-4 space-y-2.5 text-xs text-slate-200">
                      <p className="font-semibold text-white">Live Streamed Coaching (Hints-First Toggle Supported)</p>
                      <p className="leading-relaxed text-slate-300">
                        Attach any uploaded PDF context to ground tutor responses in your own syllabus material, cancel slow streams anytime, and save sessions straight to Notes &amp; Materials.
                      </p>
                    </div>
                  </div>
                )}

                {activeShowcase === 'mindmap' && (
                  <div className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="space-y-2 max-w-md">
                      <p className="text-xs font-semibold text-[#75CFF0]">Interactive Mind Map &amp; Flowchart SVG Canvas</p>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Pan, zoom, expand or collapse branches, regenerate individual branches, edit flowchart nodes inline, and export crisp high-DPI PNG or printable PDF diagrams.
                      </p>
                    </div>
                    <svg viewBox="0 0 260 130" className="w-60 h-32 shrink-0" aria-hidden="true">
                      <line x1="130" y1="65" x2="50" y2="28" stroke="#75CFF0" strokeWidth="1.5" strokeOpacity="0.65" />
                      <line x1="130" y1="65" x2="210" y2="28" stroke="#75CFF0" strokeWidth="1.5" strokeOpacity="0.65" />
                      <line x1="130" y1="65" x2="55" y2="104" stroke="#36B9E8" strokeWidth="1.5" strokeOpacity="0.65" />
                      <line x1="130" y1="65" x2="205" y2="104" stroke="#36B9E8" strokeWidth="1.5" strokeOpacity="0.65" />
                      <rect x="86" y="47" width="88" height="36" rx="10" fill="#123B56" stroke="#75CFF0" strokeWidth="1.5" />
                      <text x="130" y="69" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600">Core Concept</text>
                      {[
                        { x: 18, y: 14, label: 'Definition' },
                        { x: 176, y: 14, label: 'Mechanism' },
                        { x: 18, y: 90, label: 'Example' },
                        { x: 172, y: 90, label: 'Formula' },
                      ].map((n) => (
                        <g key={n.label}>
                          <rect x={n.x} y={n.y} width="66" height="26" rx="8" fill="#082032" stroke="#36B9E8" strokeWidth="1.2" />
                          <text x={n.x + 33} y={n.y + 17} textAnchor="middle" fill="#DFF5FF" fontSize="9.5">{n.label}</text>
                        </g>
                      ))}
                    </svg>
                  </div>
                )}

                {activeShowcase === 'quiz' && (
                  <div className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-5 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>Multi-Format Practice · MCQ / Fill-in-Blank / Match / Numerical</span>
                      <span className="font-mono text-[#75CFF0]">+XP · Streak Synced</span>
                    </div>
                    <p className="text-sm font-semibold text-white">
                      Instant grading with explanation feedback, timed attempts, and smart weak-topic recommendations.
                    </p>
                  </div>
                )}

                {activeShowcase === 'teacher' && (
                  <div className="grid sm:grid-cols-3 gap-3">
                    {[
                      { title: 'Classes & Join Codes', body: 'Create classes and let students enroll via unique join codes.' },
                      { title: 'Answer Keys', body: 'Upload structured marking schemes with partial-mark criteria.' },
                      { title: 'AI Grading Review', body: 'Inspect confidence scores, adjust marks manually, and release feedback.' },
                    ].map((c) => (
                      <div key={c.title} className="rounded-xl border border-[#1F4B6B] bg-[#0E2F49] p-4 space-y-1.5">
                        <p className="text-xs font-semibold text-white">{c.title}</p>
                        <p className="text-xs text-slate-300 leading-relaxed">{c.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: ALTERNATING FEATURE SECTIONS */}
      <section id="features" className="mx-auto max-w-7xl px-4 sm:px-6 py-16 sm:py-24 space-y-20 sm:space-y-28">
        {/* 6.1 Smart PDF Learning */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0]">Smart PDF Learning</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#123B56] dark:text-white leading-tight">
              Turn documents into understandable knowledge.
            </h2>
            <p className="text-base text-[#2E526D] dark:text-slate-300 leading-relaxed">
              Bring textbooks, handwritten scanned notes, or research papers. StudyMate reads pages cleanly, indexes chunks locally, and keeps every generated answer tied back to exact page citations.
            </p>
            <ul className="grid sm:grid-cols-2 gap-3 pt-1">
              {[
                'Digital & Scanned OCR PDF Upload',
                '12 Structured AI Summary Modes',
                'Source-Backed Answers with Page Citations',
                'High-Yield Important Points',
                'Editable Structured Study Notes',
                'One-Click Flashcards Generation',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-[#123B56] dark:text-slate-200">
                  <CheckCircle2 className="w-4 h-4 text-[#0D78AD] dark:text-[#75CFF0] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setView('documents')}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#0E2F49] px-4 py-2 text-sm font-semibold text-[#123B56] dark:text-white hover:bg-[#DFF5FF]/70 cursor-pointer"
              >
                Explore PDF Workspace
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="landing-glass-card rounded-3xl overflow-hidden p-3">
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#EAF6FD] dark:bg-[#0B263C]">
                <img
                  src={smartPdfImg}
                  alt="Stacked frosted-glass PDF sheets with a scarlet ribbon index above a dark ocean plinth"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 6.2 YouTube Learning */}
        <div id="youtube-learning" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 lg:order-2 space-y-5">
            <p className="text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0]">YouTube Learning</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#123B56] dark:text-white leading-tight">
              Turn every lecture into a learning experience.
            </h2>
            <p className="text-base text-[#2E526D] dark:text-slate-300 leading-relaxed">
              Extract exact, timestamped captions verbatim without rewriting the speaker. Search every spoken line, download selectable-text Full Transcript PDFs, save straight to My Documents, and keep Easy Learning, Q&amp;A, and Answers cleanly separated.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setView('youtube')}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Open YouTube Learning
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D78AD] dark:text-[#75CFF0]">
                <FileDown className="w-4 h-4" aria-hidden="true" />
                Selectable Transcript, Questions &amp; Answers PDFs
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 lg:order-1">
            <div className="landing-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#DFF5FF] dark:border-[#1F4B6B] pb-3">
                <p className="text-xs font-semibold text-[#123B56] dark:text-white">
                  Interactive Lecture Pipeline
                </p>
                <span className="text-[11px] font-mono text-[#0D78AD] dark:text-[#75CFF0]">
                  7 Connected Stages
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {YOUTUBE_WORKFLOW_STEPS.map((step, idx) => {
                  const active = activeWorkflowIdx === idx;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => setActiveWorkflowIdx(idx)}
                      className={`text-left rounded-xl p-2.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0D78AD] text-white shadow-sm'
                          : 'border border-[#DFF5FF] dark:border-[#1F4B6B] bg-white/80 dark:bg-[#0B263C] text-[#123B56] dark:text-slate-200 hover:border-[#36B9E8]'
                      }`}
                    >
                      <span className={`block text-[10px] font-mono tabular-nums ${active ? 'text-[#DFF5FF]' : 'text-[#0D78AD] dark:text-[#75CFF0]'}`}>
                        0{idx + 1}
                      </span>
                      <span className="block text-xs font-semibold leading-snug mt-0.5">
                        {step.title}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="rounded-xl border border-[#B7E8F8] dark:border-[#1F4B6B] bg-[#EDF9FF]/80 dark:bg-[#082032] p-4 space-y-1">
                <p className="text-xs font-semibold text-[#123B56] dark:text-white">
                  {YOUTUBE_WORKFLOW_STEPS[activeWorkflowIdx].title}
                </p>
                <p className="text-xs text-[#2E526D] dark:text-slate-300 leading-relaxed">
                  {YOUTUBE_WORKFLOW_STEPS[activeWorkflowIdx].detail}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 6.3 AI Personal Tutor */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0]">AI Personal Tutor</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#123B56] dark:text-white leading-tight">
              Your personal AI tutor, available whenever you study.
            </h2>
            <p className="text-base text-[#2E526D] dark:text-slate-300 leading-relaxed">
              Ask any question from your coursework and stream clear, structured responses tailored to how you want to revise—including bilingual Tamil support and document-grounded explanations.
            </p>
            <ul className="grid sm:grid-cols-2 gap-3 pt-1">
              {[
                'Ask Questions Any Time',
                'Simple English Explanations',
                'Full Tamil (தமிழ்) Support',
                'Context-Aware Follow-Ups',
                'Source-Backed PDF Grounding',
                'Optional Hints-First Guidance',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-[#123B56] dark:text-slate-200">
                  <MessageSquareText className="w-4 h-4 text-[#0D78AD] dark:text-[#75CFF0] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setView('tutor')}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#0E2F49] px-4 py-2 text-sm font-semibold text-[#123B56] dark:text-white hover:bg-[#DFF5FF]/70 cursor-pointer"
              >
                Ask AI Tutor
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="landing-glass-card rounded-3xl overflow-hidden p-3">
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#082032]">
                <img
                  src={aiTutorImg}
                  alt="Refractive optical glass prism illuminated in sky blue beside frosted Q&A prompt cards"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 6.4 Visual Learning */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 lg:order-2 space-y-5">
            <p className="text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0]">Visual Learning</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#123B56] dark:text-white leading-tight">
              Understand complex topics visually.
            </h2>
            <p className="text-base text-[#2E526D] dark:text-slate-300 leading-relaxed">
              Convert dense lectures and textbooks into clean, inspectable visual diagrams. Expand or collapse branches, verify sequential suitability before generating flowcharts, and export high-resolution PNGs or printable PDFs.
            </p>
            <ul className="grid sm:grid-cols-2 gap-3 pt-1">
              {[
                'Interactive Hierarchical Mind Maps',
                'Step-by-Step Process Flowcharts',
                'Explicit Concept Connections',
                'Exportable Learning Diagrams (PNG/PDF)',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-[#123B56] dark:text-slate-200">
                  <GitBranch className="w-4 h-4 text-[#0D78AD] dark:text-[#75CFF0] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6 lg:order-1">
            <div className="landing-glass-card rounded-3xl overflow-hidden p-3">
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#082032]">
                <img
                  src={visualDiagramsImg}
                  alt="Isometric 3D crystalline concept graph and branching flowchart network over dark ocean glass"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 6.5 Smart Assessments (For Students) */}
        <div id="for-students" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0]">For Students · Smart Assessments</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#123B56] dark:text-white leading-tight">
              Practice, evaluate and improve.
            </h2>
            <p className="text-base text-[#2E526D] dark:text-slate-300 leading-relaxed">
              Reinforce every topic with adaptive quizzes, SM-2 spaced-repetition flashcards, structured assignments, AI-assisted subjective answer feedback, and transparent analytics built strictly from your real attempts.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => setView('quizzes')}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#0E2F49] px-4 py-2 text-sm font-semibold text-[#123B56] dark:text-white hover:bg-[#DFF5FF]/70 cursor-pointer"
              >
                <Zap className="w-4 h-4 text-[#0D78AD] dark:text-[#75CFF0]" aria-hidden="true" />
                Practice Quizzes
              </button>
              <button
                type="button"
                onClick={() => setView('flashcards')}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#0E2F49] px-4 py-2 text-sm font-semibold text-[#123B56] dark:text-white hover:bg-[#DFF5FF]/70 cursor-pointer"
              >
                <Layers className="w-4 h-4 text-[#0D78AD] dark:text-[#75CFF0]" aria-hidden="true" />
                Flashcards Library
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="landing-glass-card rounded-3xl p-5 sm:p-6 space-y-3">
              {[
                {
                  icon: Zap,
                  title: 'Interactive Quizzes',
                  desc: 'MCQ, True/False, Fill-in-Blank, Match, Short Answer & Numerical questions.',
                },
                {
                  icon: Layers,
                  title: 'Spaced-Repetition Flashcards',
                  desc: '3D flip decks scheduled using SM-2 intervals to boost long-term recall.',
                },
                {
                  icon: ClipboardCheck,
                  title: 'Assignments & AI Evaluation',
                  desc: 'Submit structured answers against class assignments and inspect rubric marks.',
                },
                {
                  icon: BookOpen,
                  title: 'Honest Progress Analytics',
                  desc: 'Track real accuracy, XP, weak topics, and daily study goals with zero fake metrics.',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="flex items-start gap-3.5 rounded-xl border border-[#DFF5FF] dark:border-[#1F4B6B] bg-white/85 dark:bg-[#0B263C] p-3.5"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#DFF5FF] dark:bg-[#123B56] flex items-center justify-center text-[#0D78AD] dark:text-[#75CFF0] shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#123B56] dark:text-white">{card.title}</h3>
                      <p className="text-xs text-[#456A84] dark:text-slate-300 mt-0.5 leading-relaxed">{card.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 6.6 Teacher Workspace (For Teachers) */}
        <div id="for-teachers" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 lg:order-2 space-y-5">
            <p className="text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0]">For Teachers · Assessment Workspace</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#123B56] dark:text-white leading-tight">
              One intelligent workspace for modern educators.
            </h2>
            <p className="text-base text-[#2E526D] dark:text-slate-300 leading-relaxed">
              Manage classes effortlessly with join codes, build assignments, upload official marking answer keys, review student submissions, and approve AI-assisted subjective evaluations before publishing marks.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setView('teacher')}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Open Teacher Portal
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 lg:order-1">
            <div className="rounded-3xl border border-[#1F4B6B] bg-[#082032] text-[#EDF8FE] p-6 space-y-4 shadow-[0_26px_60px_-22px_rgba(8,32,50,0.45)]">
              <div className="flex items-center justify-between border-b border-[#183E5A] pb-3">
                <span className="text-xs font-semibold text-[#75CFF0]">Teacher Evaluation Controls</span>
                <span className="text-[11px] font-mono text-slate-400">Rubric Verified</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  { icon: GraduationCap, title: 'Class Management', text: 'Create cohorts and share class join codes.' },
                  { icon: HelpCircle, title: 'Assignment Builder', text: 'Publish objective & subjective tasks with due dates.' },
                  { icon: FileCheck2, title: 'Official Answer Keys', text: 'Define expected answers, keywords & partial-mark rules.' },
                  { icon: Check, title: 'AI-Assisted Evaluation', text: 'Compare submissions against keys with teacher override.' },
                  { icon: ClipboardCheck, title: 'Submission Queue', text: 'Track submitted, under review & returned states.' },
                  { icon: BookOpen, title: 'Performance Reports', text: 'Monitor class averages, weak questions & distributions.' },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <div key={t.title} className="rounded-xl border border-[#183E5A] bg-[#0D2B42] p-3.5 space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <Icon className="w-3.5 h-3.5 text-[#75CFF0] shrink-0" aria-hidden="true" />
                        <span>{t.title}</span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">{t.text}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: HOW IT WORKS (4-STEP CONNECTED TIMELINE) */}
      <section id="how-it-works" className="scroll-mt-20 border-y border-[#DFF5FF] dark:border-[#183E5A] bg-white/75 dark:bg-[#0B263C]/70 py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-12">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#0D78AD] dark:text-[#75CFF0] mb-2">How It Works</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#123B56] dark:text-white leading-tight">
              From raw material to tested mastery in four steps.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <div
                key={step.number}
                className="landing-glass-card rounded-2xl p-6 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-lg font-bold text-[#0D78AD] dark:text-[#75CFF0] tabular-nums">
                      {step.number}.
                    </span>
                    <span className="w-8 h-px bg-[#B7E8F8] dark:bg-[#36B9E8]/40" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#123B56] dark:text-white leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#456A84] dark:text-slate-300 leading-relaxed">
                    {step.description}
                  </p>
                </div>
                <p className="pt-3 border-t border-[#DFF5FF] dark:border-[#1F4B6B] text-[11px] font-medium text-[#0D78AD] dark:text-[#75CFF0]">
                  {step.outputLabel}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 8: INTERACTIVE 3D PRODUCT EXPERIENCE */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16 sm:py-24">
        <div className="rounded-3xl border border-[#1F4B6B] bg-gradient-to-br from-[#082032] via-[#0B2A42] to-[#123B56] p-6 sm:p-10 lg:p-12 text-[#EDF8FE] shadow-[0_32px_72px_-26px_rgba(8,32,50,0.55)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-semibold text-[#75CFF0]">Interactive Architecture</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                Engineered for precision study, zero fluff.
              </h2>
              <p className="text-sm text-[#B7E8F8]/85 leading-relaxed">
                Select any system layer below to inspect how AI StudyMate handles documents, verbatim video transcripts, and answer evaluations.
              </p>
              <div className="space-y-2">
                {EXPERIENCE_MODES.map((m, idx) => {
                  const active = activeExpIdx === idx;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActiveExpIdx(idx)}
                      className={`w-full text-left rounded-xl px-4 py-3 transition-all cursor-pointer ${
                        active
                          ? 'bg-[#36B9E8] text-[#082032] font-semibold'
                          : 'border border-[#1F4B6B] bg-[#0D2B42]/75 text-[#B7E8F8] hover:border-[#75CFF0]/45 hover:text-white'
                      }`}
                    >
                      <span className="text-sm">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 perspective-1000">
              <div className="landing-glass-dark rounded-2xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F4B6B] pb-4">
                  <div>
                    <p className="text-xs font-mono text-[#75CFF0]">{currentExp.label}</p>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-white mt-0.5">
                      {currentExp.headline}
                    </h3>
                  </div>
                  <Sparkles className="w-5 h-5 text-[#75CFF0] shrink-0" aria-hidden="true" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {currentExp.metrics.map((met) => (
                    <div key={met.key} className="rounded-xl border border-[#1F4B6B] bg-[#082032]/80 p-3.5">
                      <p className="text-[11px] text-slate-400">{met.key}</p>
                      <p className="text-xs sm:text-sm font-semibold text-white mt-1">{met.value}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-[#1F4B6B] bg-[#071929] p-4 space-y-2 font-mono text-xs text-[#DFF5FF]">
                  {currentExp.previewLines.map((line) => (
                    <p key={line} className="leading-relaxed">
                      • {line}
                    </p>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-[#B7E8F8]/80">
                    Accessible instantly with free Firebase sync
                  </span>
                  <button
                    type="button"
                    onClick={handleGetStarted}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Start Learning Free
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 9: FINAL CALL TO ACTION */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-20 sm:pb-24">
        <div className="landing-glass-card rounded-3xl px-6 py-12 sm:px-12 sm:py-16 text-center space-y-5">
          <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#123B56] dark:text-white leading-tight">
            Make Every Study Session Count.
          </h2>
          <p className="text-base sm:text-lg text-[#2E526D] dark:text-slate-300 max-w-xl mx-auto">
            Start learning smarter with AI StudyMate.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={handleGetStarted}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {hasSession ? 'Go to Dashboard' : 'Get Started Free'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleSignIn}
              className="min-h-[48px] inline-flex items-center justify-center rounded-xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#0E2F49] px-6 py-3 text-sm font-semibold text-[#123B56] dark:text-white hover:bg-[#DFF5FF]/70 dark:hover:bg-[#123B56] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {hasSession ? 'Open App Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 10: CLEAN PROFESSIONAL FOOTER */}
      <footer className="border-t border-[#183E5A] bg-[#082032] text-[#B7E8F8] py-12 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#36B9E8] to-[#0D78AD] flex items-center justify-center text-white">
                <GraduationCap className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="font-display text-base font-bold text-white">AI StudyMate</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed max-w-xs">
              AI-powered student learning and teacher assessment management platform. Free access with Google or Email sign-in.
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-white">Product</p>
            <ul className="space-y-2 text-xs text-slate-300">
              <li>
                <button type="button" onClick={() => scrollToSection('features')} className="hover:text-[#75CFF0] cursor-pointer">
                  Smart PDF Learning
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToSection('youtube-learning')} className="hover:text-[#75CFF0] cursor-pointer">
                  YouTube Learning
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToSection('how-it-works')} className="hover:text-[#75CFF0] cursor-pointer">
                  How It Works
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToSection('showcase')} className="hover:text-[#75CFF0] cursor-pointer">
                  Interactive Showcase
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-white">Students &amp; Teachers</p>
            <ul className="space-y-2 text-xs text-slate-300">
              <li>
                <button type="button" onClick={() => setView('dashboard')} className="hover:text-[#75CFF0] cursor-pointer">
                  Student Dashboard
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setView('documents')} className="hover:text-[#75CFF0] cursor-pointer">
                  My Documents
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setView('tutor')} className="hover:text-[#75CFF0] cursor-pointer">
                  AI Tutor
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setView('teacher')} className="hover:text-[#75CFF0] cursor-pointer">
                  Teacher Portal
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-white">Information</p>
            <ul className="space-y-2 text-xs text-slate-300">
              <li>
                <button type="button" onClick={() => setInfoDialog('about')} className="hover:text-[#75CFF0] cursor-pointer">
                  About
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setInfoDialog('contact')} className="hover:text-[#75CFF0] cursor-pointer">
                  Contact
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setInfoDialog('privacy')} className="hover:text-[#75CFF0] cursor-pointer">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setInfoDialog('terms')} className="hover:text-[#75CFF0] cursor-pointer">
                  Terms of Service
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 mt-10 pt-6 border-t border-[#183E5A] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
          <p>© {new Date().getFullYear()} AI StudyMate. All rights reserved.</p>
          <p>Student Learning &amp; Teacher Assessment Platform</p>
        </div>
      </footer>

      {/* Accessible Info / Policy Dialog */}
      {infoDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-info-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#B7E8F8] dark:border-[#75CFF0]/30 bg-white dark:bg-[#0D2F47] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <h2 id="landing-info-title" className="font-display text-lg font-bold text-[#123B56] dark:text-white">
                {infoDialog === 'about'
                  ? 'About AI StudyMate'
                  : infoDialog === 'contact'
                  ? 'Contact AI StudyMate'
                  : infoDialog === 'privacy'
                  ? 'Privacy Policy'
                  : 'Terms of Service'}
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setInfoDialog(null)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-[#DFF5FF] dark:text-slate-300 dark:hover:bg-[#123B56] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-[#2E526D] dark:text-slate-200 leading-relaxed space-y-2.5">
              {infoDialog === 'about' && (
                <p>
                  AI StudyMate helps students turn PDFs, YouTube lectures, and notes into cited summaries, separate exam questions and answers, flashcards, mind maps, and adaptive quizzes while giving teachers class, answer-key, and evaluation workflows.
                </p>
              )}
              {infoDialog === 'contact' && (
                <p>
                  For educator onboarding, feedback, or platform inquiries, reach the workspace maintainer via your registered Google account profile or open Profile &amp; Settings inside the application.
                </p>
              )}
              {infoDialog === 'privacy' && (
                <p>
                  Signed-in study documents, transcripts, quizzes, and evaluations are scoped to your authenticated Firebase user account and authorized class memberships. Guest activity remains locally stored in your browser.
                </p>
              )}
              {infoDialog === 'terms' && (
                <p>
                  AI StudyMate is provided for educational study and classroom assessment support. Generated summaries, practice questions, and AI-assisted grading suggestions should always be reviewed alongside primary academic sources.
                </p>
              )}
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setInfoDialog(null)}
                className="min-h-[38px] rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
