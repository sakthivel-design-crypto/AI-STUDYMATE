import React, { useState } from 'react';
import { Award, BookOpen, Compass, Flame, Lock, Star, Target, Trophy, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BADGES, LEVELS } from '../utils/gamification';
import { DailyChallengeView, LeaderboardView } from './DailyAndLeaderboardViews';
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

export const AchievementsView: React.FC<{ initialTab?: 'badges' | 'daily' | 'leaderboard' }> = ({
  initialTab = 'badges',
}) => {
  const { stats } = useApp();
  const [tab, setTab] = useState<'badges' | 'daily' | 'leaderboard'>(initialTab);
  const unlockedSet = new Set(stats.unlockedBadges);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Achievements &amp; Challenges
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track unlocked badges, 10-level progression, daily streaks, and opt-in community rankings.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
          {[
            { id: 'badges' as const, label: `Badges (${unlockedSet.size}/${BADGES.length})` },
            { id: 'daily' as const, label: 'Daily Challenge' },
            { id: 'leaderboard' as const, label: 'Leaderboard' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                tab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'daily' && <DailyChallengeView />}
      {tab === 'leaderboard' && <LeaderboardView />}

      {tab === 'badges' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {BADGES.map((badge) => {
              const unlocked = unlockedSet.has(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`card-3d rounded-2xl border p-4 ${
                    unlocked
                      ? 'border-[#87CEEB]/70 bg-white dark:bg-slate-900'
                      : 'border-slate-200/80 dark:border-slate-800 bg-white/45 dark:bg-[#0B1B2E]/45 backdrop-blur-md opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-transform ${
                        unlocked
                          ? 'badge-3d-unlocked glass-droplet text-[#0D78AD] dark:text-[#75CFF0]'
                          : 'bg-slate-200/70 dark:bg-slate-800/80 text-slate-400'
                      }`}
                    >
                      {unlocked ? <BadgeIcon icon={badge.icon} className="w-5 h-5" /> : <Lock className="w-4 h-4" aria-hidden="true" />}
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {unlocked ? 'Unlocked' : 'Locked'}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">{badge.title}</h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{badge.requirement}</p>
                </div>
              );
            })}
          </div>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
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
                        ? 'bg-[#DDF3FF]/70 dark:bg-[#87CEEB]/15 text-[#1875AD] dark:text-[#87CEEB] font-bold'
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
      )}
    </div>
  );
};
