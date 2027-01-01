import React from 'react';
import { Award, Trophy, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const LevelUpModal: React.FC = () => {
  const { levelUpEvent, dismissLevelUp } = useApp();
  if (!levelUpEvent) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Level up achievement"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
    >
      <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto card-theme rounded-3xl border border-amber-400/40 bg-white dark:bg-slate-900 p-7 text-center shadow-2xl">
        <button
          type="button"
          onClick={dismissLevelUp}
          aria-label="Close celebration"
          className="absolute right-4 top-4 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-100"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="badge-3d-unlocked mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-amber-900">
          <Trophy className="w-8 h-8" aria-hidden="true" />
        </div>

        <p className="mt-4 text-xs font-medium theme-accent-text">
          Milestone unlocked
        </p>
        <h2 className="font-display mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
          Level {levelUpEvent.level} — {levelUpEvent.title}
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Your consistent practice is paying off. Keep your momentum going!
        </p>

        {levelUpEvent.badges.length > 0 && (
          <div className="mt-5 space-y-2 text-left">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              New badges earned
            </p>
            {levelUpEvent.badges.map((badge) => (
              <div
                key={badge.id}
                className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3"
              >
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {badge.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {badge.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={dismissLevelUp}
          className="mt-6 w-full min-h-[44px] rounded-xl btn-theme text-white text-sm font-semibold transition-colors"
        >
          Continue Learning
        </button>
      </div>
    </div>
  );
};
