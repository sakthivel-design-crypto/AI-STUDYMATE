import React from 'react';
import { X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navigation } from './components/Navigation';
import { HomeView } from './components/HomeView';
import { DocumentsView } from './components/DocumentsView';
import { SubjectsView } from './components/SubjectsView';
import { QuizView } from './components/QuizView';
import { FlashcardsView } from './components/FlashcardsView';
import { DashboardView } from './components/DashboardView';
import { DailyChallengeView, LeaderboardView } from './components/DailyAndLeaderboardViews';
import { ProfileSettingsView } from './components/ProfileSettingsView';
import { AuthModal } from './components/AuthModal';
import { LevelUpModal } from './components/LevelUpModal';
import { OfflineIndicator } from './components/PWAInstallBanner';

const AppShell: React.FC = () => {
  const { view, setView, toasts, dismissToast } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#22141B] dark:text-slate-100 transition-colors duration-200">
      <Navigation />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 pt-6 pb-24 md:py-10">
        {view === 'home' && <HomeView />}
        {view === 'documents' && <DocumentsView />}
        {view === 'subjects' && <SubjectsView />}
        {view === 'quizzes' && <QuizView />}
        {view === 'flashcards' && <FlashcardsView />}
        {view === 'dashboard' && <DashboardView />}
        {view === 'daily' && <DailyChallengeView />}
        {view === 'leaderboard' && <LeaderboardView />}
        {view === 'profile' && <ProfileSettingsView />}
      </main>

      <footer className="no-print border-t border-slate-200 dark:border-slate-800/80 py-6 mb-16 md:mb-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p>AI StudyMate — Learning &amp; Knowledge Platform</p>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setView('flashcards')} className="hover:text-slate-900 dark:hover:text-white">
              Flashcards
            </button>
            <button type="button" onClick={() => setView('daily')} className="hover:text-slate-900 dark:hover:text-white">
              Daily Challenge
            </button>
            <button type="button" onClick={() => setView('leaderboard')} className="hover:text-slate-900 dark:hover:text-white">
              Leaderboard
            </button>
            <button type="button" onClick={() => setView('profile')} className="hover:text-slate-900 dark:hover:text-white">
              Settings
            </button>
          </div>
        </div>
      </footer>

      {/* Toast Notifications */}
      <div
        aria-live="polite"
        className="no-print fixed bottom-20 md:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-medium text-slate-800 dark:text-slate-100 shadow-lg"
          >
            <span className="flex-1">{t.title}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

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
