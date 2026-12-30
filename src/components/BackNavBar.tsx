import React from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppView } from '../types';

const LABELS: Record<AppView, string> = {
  landing: 'AI StudyMate',
  home: 'Welcome',
  dashboard: 'Dashboard',
  learning: 'My Learning',
  documents: 'My Documents',
  subjects: 'My Learning',
  youtube: 'YouTube Learning',
  notes: 'Notes & Materials',
  tutor: 'AI Tutor',
  assignments: 'Assignments',
  evaluation: 'Answer Evaluation',
  quizzes: 'Quizzes & Mock Tests',
  flashcards: 'Flashcards',
  planner: 'Study Planner',
  analytics: 'Performance Analytics',
  teacher: 'Teacher Portal',
  achievements: 'Achievements',
  daily: 'Daily Challenge',
  leaderboard: 'Leaderboard',
  profile: 'Profile & Settings',
};

export const BackNavBar: React.FC = () => {
  const { view, setView, goBack, canGoBack, breadcrumbs, navHistory } = useApp();

  if (view === 'dashboard' && !breadcrumbs?.length) return null;

  const previousView = navHistory.length > 0 ? navHistory[navHistory.length - 1] : null;
  const crumbs =
    breadcrumbs && breadcrumbs.length > 0
      ? breadcrumbs
      : [
          { label: 'Dashboard', onClick: () => setView('dashboard') },
          ...(previousView && previousView !== 'dashboard' && previousView !== view
            ? [{ label: LABELS[previousView], onClick: () => goBack() }]
            : []),
          { label: LABELS[view] },
        ];

  return (
    <div className="no-print mb-5 flex flex-wrap items-center gap-3">
      {canGoBack && (
        <button
          type="button"
          onClick={goBack}
          aria-label="Go back"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/90 dark:border-[#75CFF0]/30 bg-white/80 dark:bg-[#123B56]/70 px-3.5 py-2 text-xs font-semibold text-[#123B56] dark:text-[#EDF8FE] shadow-[0_6px_16px_-8px_rgba(18,59,86,0.2)] backdrop-blur-md hover:border-[#75CFF0] hover:bg-[#DFF5FF]/80 dark:hover:bg-[#184B6E]/80 transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#0D78AD] dark:text-[#75CFF0]" aria-hidden="true" />
          Back
        </button>
      )}

      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400 min-w-0">
        {crumbs.map((crumb, idx) => {
          const isLast = idx === crumbs.length - 1;
          return (
            <React.Fragment key={`${crumb.label}_${idx}`}>
              {idx > 0 && <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />}
              {crumb.onClick && !isLast ? (
                <button
                  type="button"
                  onClick={crumb.onClick}
                  className="hover:text-[#0D78AD] dark:hover:text-[#75CFF0] transition-colors truncate max-w-[160px] cursor-pointer"
                >
                  {crumb.label}
                </button>
              ) : (
                <span className={`${isLast ? 'font-semibold text-[#123B56] dark:text-white' : ''} truncate max-w-[200px]`}>
                  {crumb.label}
                </span>
              )}
            </React.Fragment>
          );
        })}
      </nav>
    </div>
  );
};
