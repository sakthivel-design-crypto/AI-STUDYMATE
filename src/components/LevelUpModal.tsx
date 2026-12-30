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
      <div className="relative w-full max-w-md rounded-2xl border border-blue-500/30 bg-white dark:bg-slate-900 p-7 text-center shadow-2xl">
        <button
          type="button"
          onClick={dismissLevelUp}
          aria-label="Close celebration"
          className="absolute right-4 top-4 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-100"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-[#399CD1] to-[#1875AD] ring-2 ring-[#E63946]/35 text-white flex items-center justify-center shadow-[0_14px_30px_-8px_rgba(24,117,173,0.55)]">
          <Trophy className="w-8 h-8" aria-hidden="true" />
        </div>

        <p className="mt-4 text-xs font-medium text-blue-600 dark:text-blue-400">
          Milestone unlocked
        </p>
        <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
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
          className="mt-6 w-full min-h-[44px] rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors"
        >
          Continue Learning
        </button>
      </div>
    </div>
  );
};
