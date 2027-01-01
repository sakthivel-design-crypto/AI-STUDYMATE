import React, { Suspense, lazy, useEffect } from 'react';
import {
  CircleCheck,
  CircleX,
  Info,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import { AppProvider, useApp, type ToastNotice } from './context/AppContext';
import type { AppView } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Logo } from './components/Logo';
import { Navigation } from './components/Navigation';
import { BackNavBar } from './components/BackNavBar';
import { LandingPageView } from './components/LandingPageView';
import { SectionArtBackground } from './components/SectionArtBackground';
import { DashboardView } from './components/DashboardView';
import { AuthModal } from './components/AuthModal';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { LevelUpModal } from './components/LevelUpModal';
import { OfflineIndicator, PWAInstallBanner } from './components/PWAInstallBanner';

/**
 * Layout contract with Navigation.tsx:
 *  - Expanded sidebar is w-72 -> content column gets lg:pl-72
 *  - Minimized sidebar fully hidden -> content full width lg:pl-0,
 *    reopened from the 3-dot button in the top bar (desktop).
 *  - Below lg the sidebar is an overlay drawer, so no left padding.
 */


// v15 speed: heavy section views code-split — first load only ships
// landing + dashboard + shell; each section loads on first open.
const MyLearningView = lazy(() => import('./components/MyLearningView').then((m) => ({ default: m.MyLearningView })));
const DocumentsView = lazy(() => import('./components/DocumentsView').then((m) => ({ default: m.DocumentsView })));
const SubjectsView = lazy(() => import('./components/SubjectsView').then((m) => ({ default: m.SubjectsView })));
const YouTubeLearningView = lazy(() => import('./components/YouTubeLearningView').then((m) => ({ default: m.YouTubeLearningView })));
const NotesView = lazy(() => import('./components/NotesView').then((m) => ({ default: m.NotesView })));
const AITutorView = lazy(() => import('./components/AITutorView').then((m) => ({ default: m.AITutorView })));
const AssignmentsView = lazy(() => import('./components/AssignmentsView').then((m) => ({ default: m.AssignmentsView })));
const AnswerEvaluationView = lazy(() => import('./components/AnswerEvaluationView').then((m) => ({ default: m.AnswerEvaluationView })));
const QuizView = lazy(() => import('./components/QuizView').then((m) => ({ default: m.QuizView })));
const FlashcardsView = lazy(() => import('./components/FlashcardsView').then((m) => ({ default: m.FlashcardsView })));
const StudyPlannerView = lazy(() => import('./components/StudyPlannerView').then((m) => ({ default: m.StudyPlannerView })));
const AnalyticsView = lazy(() => import('./components/AnalyticsView').then((m) => ({ default: m.AnalyticsView })));
const TeacherPortalView = lazy(() => import('./components/TeacherPortalView').then((m) => ({ default: m.TeacherPortalView })));
const AchievementsView = lazy(() => import('./components/AchievementsView').then((m) => ({ default: m.AchievementsView })));
const ProfileSettingsView = lazy(() => import('./components/ProfileSettingsView').then((m) => ({ default: m.ProfileSettingsView })));
const DailyChallengeView = lazy(() => import('./components/DailyAndLeaderboardViews').then((m) => ({ default: m.DailyChallengeView })));
const LeaderboardView = lazy(() => import('./components/DailyAndLeaderboardViews').then((m) => ({ default: m.LeaderboardView })));
const ExamCountdownView = lazy(() => import('./components/ToolViews').then((m) => ({ default: m.ExamCountdownView })));
const FocusTimerView = lazy(() => import('./components/ToolViews').then((m) => ({ default: m.FocusTimerView })));
const PhotoDoubtView = lazy(() => import('./components/ToolViews').then((m) => ({ default: m.PhotoDoubtView })));
const ProgressCardView = lazy(() => import('./components/ToolViews').then((m) => ({ default: m.ProgressCardView })));
const SpinLearnView = lazy(() => import('./components/ToolViews').then((m) => ({ default: m.SpinLearnView })));
const TimetableView = lazy(() => import('./components/ToolViews').then((m) => ({ default: m.TimetableView })));

const ViewLoading: React.FC = () => (
  <div className="space-y-4 py-6" aria-label="Loading section">
    <div className="h-8 w-1/3 animate-pulse rounded-xl bg-slate-200/80 dark:bg-white/10" />
    <div className="h-40 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-white/[0.07]" />
    <div className="h-40 animate-pulse rounded-3xl bg-slate-200/60 dark:bg-white/[0.05]" />
  </div>
);

const renderView = (view: Exclude<AppView, 'landing'>): React.ReactNode => {
  switch (view) {
    case 'dashboard':
      return <DashboardView />;
    case 'learning':
      return <MyLearningView />;
    case 'documents':
      return <DocumentsView />;
    case 'subjects':
      return <SubjectsView />;
    case 'youtube':
      return <YouTubeLearningView />;
    case 'notes':
      return <NotesView />;
    case 'tutor':
      return <AITutorView />;
    case 'assignments':
      return <AssignmentsView />;
    case 'evaluation':
      return <AnswerEvaluationView />;
    case 'quizzes':
      return <QuizView />;
    case 'flashcards':
      return <FlashcardsView />;
    case 'planner':
      return <StudyPlannerView />;
    case 'analytics':
      return <AnalyticsView />;
    case 'teacher':
      return <TeacherPortalView />;
    case 'achievements':
      return <AchievementsView />;
    case 'daily':
      return <DailyChallengeView />;
    case 'leaderboard':
      return <LeaderboardView />;
    case 'profile':
      return <ProfileSettingsView />;
    case 'photo-doubt':
      return <PhotoDoubtView />;
    case 'spin-learn':
      return <SpinLearnView />;
    case 'focus-timer':
      return <FocusTimerView />;
    case 'exam-countdown':
      return <ExamCountdownView />;
    case 'progress-card':
      return <ProgressCardView />;
    case 'timetable':
      return <TimetableView />;
    default:
      return <DashboardView />;
  }
};

const TOAST_STYLES: Record<ToastNotice['kind'], { icon: LucideIcon; iconClass: string; ringClass: string }> = {
  success: {
    icon: CircleCheck,
    iconClass: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300',
    ringClass: 'ring-emerald-200/80 dark:ring-emerald-300/25',
  },
  error: {
    icon: CircleX,
    iconClass: 'bg-rose-100 text-rose-600 dark:bg-rose-400/15 dark:text-rose-300',
    ringClass: 'ring-rose-200/80 dark:ring-rose-300/25',
  },
  warning: {
    icon: TriangleAlert,
    iconClass: 'bg-amber-100 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300',
    ringClass: 'ring-amber-200/80 dark:ring-amber-300/25',
  },
  info: {
    icon: Info,
    iconClass: 'bg-[#EEF2FF] text-[#2563EB] dark:bg-[#A5B4FC]/15 dark:text-[#A5B4FC]',
    ringClass: 'ring-[#A5B4FC]/40 dark:ring-[#A5B4FC]/25',
  },
};

const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="no-print pointer-events-none fixed bottom-24 right-4 z-[90] flex w-[min(92vw,360px)] flex-col gap-2.5 sm:right-6 lg:bottom-6"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.kind];
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`liquid-glass page-enter-3d pointer-events-auto flex items-start gap-3 rounded-2xl bg-white/85 dark:bg-[#1E2642]/95 px-4 py-3 shadow-[0_24px_48px_-20px_rgba(11,16,32,0.65)] ring-1 backdrop-blur-xl ${style.ringClass}`}
          >
            <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${style.iconClass}`}>
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <p className="min-w-0 flex-1 pt-1 text-sm font-semibold leading-snug text-[#0F172A] dark:text-[#E8ECF8]">
              {toast.title}
            </p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/70 dark:hover:bg-white/10 hover:text-[#0F172A] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

const UnsavedChangesDialog: React.FC = () => {
  const { unsavedPrompt, confirmDiscardUnsaved, cancelDiscardUnsaved } = useApp();
  if (!unsavedPrompt) return null;

  return (
    <div className="no-print fixed inset-0 z-[95] flex items-center justify-center bg-[#0B1020]/60 p-4 backdrop-blur-sm">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="unsaved-dialog-title"
        aria-describedby="unsaved-dialog-description"
        className="liquid-glass page-enter-3d max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl bg-white/90 dark:bg-[#0F172A]/95 p-6 shadow-[0_40px_90px_-30px_rgba(11,16,32,0.9)] ring-1 ring-white/80 dark:ring-[#A5B4FC]/25 backdrop-blur-2xl sm:p-7"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300 ring-1 ring-amber-200/80 dark:ring-amber-300/25">
          <TriangleAlert className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2
          id="unsaved-dialog-title"
          className="font-display mt-4 text-xl font-bold tracking-tight text-[#0F172A] dark:text-white"
        >
          Unsaved changes
        </h2>
        <p id="unsaved-dialog-description" className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {unsavedPrompt}
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            autoFocus
            onClick={cancelDiscardUnsaved}
            className="inline-flex items-center justify-center rounded-2xl border border-white/90 dark:border-[#A5B4FC]/30 bg-white/80 dark:bg-white/[0.06] px-5 py-2.5 text-sm font-bold text-[#0F172A] dark:text-[#E8ECF8] shadow-[0_10px_24px_-14px_rgba(15,23,42,0.5)] backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-[#A5B4FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer"
          >
            Keep editing
          </button>
          <button
            type="button"
            onClick={confirmDiscardUnsaved}
            className="btn-3d inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-rose-500 to-rose-700 px-5 py-2.5 text-sm font-bold text-white shadow-[0_16px_32px_-14px_rgba(225,29,72,0.9)] ring-1 ring-rose-300/60 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-14px_rgba(225,29,72,1)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 cursor-pointer"
          >
            Discard &amp; continue
          </button>
        </div>
      </div>
    </div>
  );
};

const Shell: React.FC = () => {
  const { view, sidebarCollapsed } = useApp();

  // Every view starts at the top, like a fresh page.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  return (
    <div
      data-view-theme={view}
      className="app-shell relative overflow-x-clip bg-[#F7F8FC] font-sans text-[#0F172A] dark:bg-[#0B1020] dark:text-[#E8ECF8]"
    >
      {/* Full-screen realistic 3D animated background for EVERY section,
          landing included; crossfades when the view changes. This is the
          main background layer (the old WebGL canvas sat behind it). */}
      <SectionArtBackground view={view} />
      <div aria-hidden="true" className="theme-ambient" />

      {view === 'landing' ? (
        <div className="relative z-10">
          <LandingPageView />
        </div>
      ) : (
        <div
          className={`relative z-10 transition-[padding] duration-200 ${
            sidebarCollapsed ? 'lg:pl-0' : 'lg:pl-72'
          }`}
        >
          <Navigation />
          <main className="shell-content-pad mx-auto w-full min-w-0 max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <BackNavBar />
            <div key={view} className="page-enter-3d">
              <Suspense fallback={<ViewLoading />}>{renderView(view)}</Suspense>
            </div>
            
          </main>
        </div>
      )}

      {/* Global overlays — always mounted, they self-hide when inactive */}
      <AuthModal />
      <NotificationsDrawer />
      <LevelUpModal />
      <PWAInstallBanner />
      <OfflineIndicator />
      <ToastStack />
      <UnsavedChangesDialog />
    </div>
  );
};

const App: React.FC = () => (
  <ErrorBoundary>
    <AppProvider>
      <Shell />
    </AppProvider>
  </ErrorBoundary>
);

export default App;
