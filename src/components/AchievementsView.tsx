import React from 'react';
import { SectionScene } from './SectionScene';
import { Award, BookOpen, Compass, Flame, Lock, Star, Target, Trophy, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BADGES, LEVELS } from '../utils/gamification';
import type { BadgeDefinition } from '../types';

function BadgeIcon({ icon, className }: { icon: BadgeDefinition['icon']; className?: string }) {
  switch (icon) {
    case 'trophy': return <Trophy className={className} aria-hidden="true" />;
    case 'star': return <Star className={className} aria-hidden="true" />;
    case 'target': return <Target className={className} aria-hidden="true" />;
    case 'flame': return <Flame className={className} aria-hidden="true" />;
    case 'award': return <Award className={className} aria-hidden="true" />;
    case 'compass': return <Compass className={className} aria-hidden="true" />;
    case 'book': return <BookOpen className={className} aria-hidden="true" />;
    default: return <Zap className={className} aria-hidden="true" />;
  }
}

export const AchievementsView: React.FC<{ initialTab?: 'badges' | 'daily' | 'leaderboard' }> = () => {
  /* v17: Daily Challenge + Leaderboard blocks removed from inside
     Achievements (they remain their own views elsewhere). The
     initialTab prop is kept in the type for caller compatibility
     and intentionally ignored — badges always show. */
  const { stats } = useApp();
  const unlockedSet = new Set(stats.unlockedBadges);

  return (
    <div className="space-y-6">
      <div className="section-banner card-3d rounded-3xl p-5 sm:p-6">
        <SectionScene view="achievements" />
        <div>
          <h1 className="type-h1 font-display font-bold text-white">
            Achievements
          </h1>
          <p className="mt-1 type-body text-white/85">
            Track unlocked badges ({unlockedSet.size}/{BADGES.length}) and your 10-level progression.
          </p>
        </div>
      </div>

      <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {BADGES.map((badge) => {
              const unlocked = unlockedSet.has(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`card-3d rounded-2xl border p-4 ${
                    unlocked
                      ? 'border-amber-400/60 bg-white dark:bg-slate-900'
                      : 'border-slate-200/80 dark:border-slate-800 bg-white/45 dark:bg-[#0B1020]/45 backdrop-blur-md opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                        unlocked
                          ? 'badge-3d-unlocked text-amber-900'
                          : 'bg-slate-200/70 dark:bg-slate-800/80 text-slate-400'
                      }`}
                    >
                      {unlocked ? <BadgeIcon icon={badge.icon} className="w-5 h-5" /> : <Lock className="w-4 h-4" aria-hidden="true" />}
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {unlocked ? 'Unlocked' : 'Locked'}
                    </span>
                  </div>
                  <h3 className="font-display mt-3 text-sm font-semibold text-slate-900 dark:text-white">{badge.title}</h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{badge.requirement}</p>
                </div>
              );
            })}
          </div>

          <section className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
              10-Level Roadmap
            </h2>
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {LEVELS.map((lvl) => {
                const reached = stats.totalXp >= lvl.minXp;
                return (
                  <li
                    key={lvl.level}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 ${
                      lvl.level === stats.level
                        ? 'bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] theme-accent-text font-bold'
                        : reached
                        ? 'text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950/50'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    <span>Lv.{lvl.level} {lvl.title}</span>
                    <span className="font-mono tabular-nums">{lvl.minXp.toLocaleString()} XP</span>
                  </li>
                );
              })}
            </ol>
          </section>
      </div>
    </div>
  );
};
