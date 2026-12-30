import React from 'react';
import { X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navigation } from './components/Navigation';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { HomeView } from './components/HomeView';
import { DashboardView } from './components/DashboardView';
import { MyLearningView } from './components/MyLearningView';
import { DocumentsView } from './components/DocumentsView';
import { YouTubeLearningView } from './components/YouTubeLearningView';
import { NotesView } from './components/NotesView';
import { AITutorView } from './components/AITutorView';
import { AssignmentsView } from './components/AssignmentsView';
import { AnswerEvaluationView } from './components/AnswerEvaluationView';
import { QuizView } from './components/QuizView';
import { FlashcardsView } from './components/FlashcardsView';
import { StudyPlannerView } from './components/StudyPlannerView';
import { AnalyticsView } from './components/AnalyticsView';
import { TeacherPortalView } from './components/TeacherPortalView';
import { AchievementsView } from './components/AchievementsView';
import { ProfileSettingsView } from './components/ProfileSettingsView';
import { AuthModal } from './components/AuthModal';
import { LevelUpModal } from './components/LevelUpModal';
import { OfflineIndicator } from './components/PWAInstallBanner';
import { BackNavBar } from './components/BackNavBar';
import { LandingPageView } from './components/LandingPageView';

const AppShell: React.FC = () => {
  const {
    view,
    setView,
    sidebarCollapsed,
    toasts,
    dismissToast,
    unsavedPrompt,
    confirmDiscardUnsaved,
    cancelDiscardUnsaved,
  } = useApp();

  return (
    <div className="relative min-h-screen flex flex-col text-slate-900 dark:text-slate-100 transition-colors duration-200 overflow-x-clip">
      {view === 'landing' ? (
        <LandingPageView />
      ) : (
        <>
          {/* Subtle 3D liquid-glass ambient orbs & realistic floating water droplets */}
          <div aria-hidden="true" className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            <div className="float-orb hidden sm:block absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#75CFF0]/30 dark:bg-[#36B9E8]/14 blur-3xl" />
            <div className="hidden md:block absolute top-1/3 -right-28 w-[30rem] h-[30rem] rounded-full bg-[#B7E8F8]/42 dark:bg-[#0D78AD]/22 blur-3xl" />
            <div className="hidden lg:block absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-[#DFF5FF]/65 dark:bg-[#75CFF0]/10 blur-3xl" />
            {/* Floating 3D glass water droplet spheres */}
            <div className="glass-droplet float-gentle hidden xl:block absolute top-24 right-[6%] w-14 h-14 opacity-60" />
            <div className="glass-droplet float-orb hidden xl:block absolute bottom-28 right-[14%] w-9 h-9 opacity-50" />
            <div className="glass-droplet float-gentle hidden 2xl:block absolute top-[55%] left-[275px] w-7 h-7 opacity-45" />
          </div>

          <Navigation />

          <div
            className={`flex-1 flex flex-col transition-[padding] duration-200 ${
              sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[256px]'
            }`}
          >
            <main key={view} className="page-enter flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-5 sm:py-7">
              <BackNavBar />
              {view === 'home' && <HomeView />}
              {view === 'dashboard' && <DashboardView />}
              {(view === 'learning' || view === 'subjects') && <MyLearningView />}
              {view === 'documents' && <DocumentsView />}
              {view === 'youtube' && <YouTubeLearningView />}
              {view === 'notes' && <NotesView />}
              {view === 'tutor' && <AITutorView />}
              {view === 'assignments' && <AssignmentsView />}
              {view === 'evaluation' && <AnswerEvaluationView />}
              {view === 'quizzes' && <QuizView />}
              {view === 'flashcards' && <FlashcardsView />}
              {view === 'planner' && <StudyPlannerView />}
              {view === 'analytics' && <AnalyticsView />}
              {view === 'teacher' && <TeacherPortalView />}
              {view === 'achievements' && <AchievementsView initialTab="badges" />}
              {view === 'daily' && <AchievementsView initialTab="daily" />}
              {view === 'leaderboard' && <AchievementsView initialTab="leaderboard" />}
              {view === 'profile' && <ProfileSettingsView />}
            </main>

            <footer className="no-print border-t border-slate-200/80 dark:border-slate-800/80 bg-white/40 dark:bg-[#0B1B2E]/50 backdrop-blur-md py-5">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <p>AI StudyMate — Student Learning &amp; Teacher Assessment Platform</p>
                <div className="flex flex-wrap items-center justify-center gap-4">
                  <button type="button" onClick={() => setView('youtube')} className="hover:text-[#1875AD] dark:hover:text-[#87CEEB] transition-colors">
                    YouTube Learning
                  </button>
                  <button type="button" onClick={() => setView('tutor')} className="hover:text-[#1875AD] dark:hover:text-[#87CEEB] transition-colors">
                    AI Tutor
                  </button>
                  <button type="button" onClick={() => setView('teacher')} className="hover:text-[#1875AD] dark:hover:text-[#87CEEB] transition-colors">
                    Teacher Portal
                  </button>
                  <button type="button" onClick={() => setView('profile')} className="hover:text-[#1875AD] dark:hover:text-[#87CEEB] transition-colors">
                    Settings
                  </button>
                </div>
              </div>
            </footer>
          </div>
        </>
      )}

      {/* Toast Notifications */}
      <div
        aria-live="polite"
        className="no-print fixed bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-medium text-slate-800 dark:text-slate-100 shadow-lg backdrop-blur-md"
          >
            <span className="flex-1">{t.title}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-[#E63946] transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      {unsavedPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-dialog-title"
          className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/95 dark:border-[#75CFF0]/35 bg-white/95 dark:bg-[#0D2F47]/95 shadow-[0_24px_60px_-16px_rgba(18,59,86,0.45)] backdrop-blur-xl p-6 space-y-4">
            <h2 id="unsaved-dialog-title" className="font-display text-lg font-bold text-[#123B56] dark:text-white">
              Leave with unsaved changes?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {unsavedPrompt}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={cancelDiscardUnsaved}
                className="min-h-[38px] rounded-xl border border-[#B7E8F8] dark:border-slate-700 bg-white/80 dark:bg-slate-900 px-4 text-xs font-semibold text-[#123B56] dark:text-slate-200 hover:bg-[#DFF5FF] cursor-pointer"
              >
                Stay &amp; Keep Editing
              </button>
              <button
                type="button"
                onClick={confirmDiscardUnsaved}
                className="min-h-[38px] rounded-xl bg-[#E63946] px-4 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                Discard &amp; Leave
              </button>
            </div>
          </div>
        </div>
      )}

      <NotificationsDrawer />
      <OfflineIndicator />
      <AuthModal />
      <LevelUpModal />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
