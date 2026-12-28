import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, BookOpen, Compass, Flame, Lock, Star, Target, Trophy, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BADGES, LEVELS, buildPersonalizedRecommendations } from '../utils/gamification';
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

export const DashboardView: React.FC = () => {
  const { stats, attempts, activities, documents, setView, launchQuizPreset } = useApp();

  const recs = useMemo(() => buildPersonalizedRecommendations(attempts), [attempts]);

  const subjectChartData = useMemo(() => {
    const map = new Map<string, { subject: string; correct: number; total: number; xp: number }>();
    for (const a of attempts) {
      const prev = map.get(a.subjectName) ?? { subject: a.subjectName, correct: 0, total: 0, xp: 0 };
      prev.correct += a.correctCount;
      prev.total += a.totalQuestions;
      prev.xp += a.xpEarned;
      map.set(a.subjectName, prev);
    }
    return Array.from(map.values())
      .map((r) => ({
        subject: r.subject.length > 12 ? r.subject.slice(0, 12) + '…' : r.subject,
        accuracy: r.total > 0 ? Math.round((r.correct / r.total) * 100) : 0,
        xp: r.xp,
      }))
      .slice(0, 8);
  }, [attempts]);

  const trendData = useMemo(() => {
    const chronological = [...attempts].reverse();
    let runningXp = 0;
    return chronological.slice(-12).map((a, idx) => {
      runningXp += a.xpEarned;
      return {
        session: `#${idx + 1}`,
        accuracy: a.accuracy,
        xp: runningXp,
        earned: a.xpEarned,
      };
    });
  }, [attempts]);

  const weeklyData = useMemo(() => {
    const days: Array<{ label: string; key: string; quizzes: number; xp: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      const key = d.toISOString().slice(0, 10);
      days.push({
        label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        key,
        quizzes: 0,
        xp: 0,
      });
    }
    for (const a of attempts) {
      const key = a.createdAt.slice(0, 10);
      const slot = days.find((d) => d.key === key);
      if (slot) {
        slot.quizzes += 1;
        slot.xp += a.xpEarned;
      }
    }
    return days;
  }, [attempts]);

  const unlockedSet = new Set(stats.unlockedBadges);
  const subjectsStudied = new Set(attempts.map((a) => a.subjectId)).size;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            Learning Dashboard
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Real performance analytics, XP progression, and achievement milestones derived from your activity.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setView('quizzes')}
          className="self-start sm:self-auto min-h-[42px] rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
        >
          Take a Quiz
        </button>
      </div>

      {/* Level Progress Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Current rank</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Level {stats.level} — {stats.levelTitle}
            </h2>
          </div>
          <p className="font-mono tabular-nums text-sm text-slate-600 dark:text-slate-300">
            {stats.totalXp.toLocaleString()} XP total
            {stats.xpToNext > 0 ? ` · ${stats.xpToNext.toLocaleString()} XP to next level` : ' · Max level reached'}
          </p>
        </div>
        <div className="mt-4 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-blue-300 rounded-full transition-all duration-500"
            style={{ width: `${stats.levelProgress}%` }}
          />
        </div>
      </section>

      {/* Real KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Quizzes Completed', value: stats.quizzesCompleted },
          { label: 'Questions Attempted', value: stats.questionsAttempted },
          { label: 'Correct Answers', value: stats.correctAnswers },
          { label: 'Accuracy', value: `${stats.accuracy}%` },
          { label: 'Learning Streak', value: `${stats.streak} days` },
          { label: 'Study Time', value: `${stats.totalStudyMinutes} min` },
          { label: 'Subjects Studied', value: subjectsStudied },
          { label: 'Documents Indexed', value: documents.length },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
              {item.value}
            </p>
          </div>
        ))}
      </section>

      {/* Charts */}
      {attempts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No quiz analytics yet
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Complete your first quiz to unlock live charts for weekly activity, subject mastery,
            accuracy trends, and XP growth. We never display placeholder statistics.
          </p>
          <button
            type="button"
            onClick={() => setView('quizzes')}
            className="mt-5 min-h-[44px] rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Start Your First Quiz
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Weekly XP Earned
            </h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D9B7C2" opacity={0.35} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#9C7886' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#9C7886' }} />
                  <Tooltip />
                  <Bar dataKey="xp" name="XP" fill="#9D174D" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Subject-wise Accuracy (%)
            </h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D9B7C2" opacity={0.35} />
                  <XAxis dataKey="subject" tick={{ fontSize: 11, fill: '#9C7886' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#9C7886' }} />
                  <Tooltip />
                  <Bar dataKey="accuracy" name="Accuracy %" fill="#E9A1B2" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Accuracy Trend
            </h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D9B7C2" opacity={0.35} />
                  <XAxis dataKey="session" tick={{ fontSize: 12, fill: '#9C7886' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#9C7886' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="accuracy" name="Accuracy %" stroke="#9D174D" strokeWidth={2.5} dot={{ r: 3, fill: '#E9A1B2', stroke: '#9D174D' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Cumulative XP Growth
            </h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D9B7C2" opacity={0.35} />
                  <XAxis dataKey="session" tick={{ fontSize: 12, fill: '#9C7886' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#9C7886' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="xp" name="Total XP" stroke="#9D174D" fill="#E9A1B2" fillOpacity={0.35} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Personalized Topic Recommendations */}
      {recs.allTopics.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Personalized Study Plan
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recs.allTopics.slice(0, 6).map((t) => (
              <div
                key={`${t.subjectId}-${t.topic}`}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.topic}{' '}
                    <span className="font-normal text-xs text-slate-500">· {t.subjectName}</span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{t.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    launchQuizPreset({
                      subjectId: t.subjectId,
                      topic: t.topic,
                      difficulty: t.recommendedDifficulty,
                    })
                  }
                  className="self-start sm:self-auto text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  Practice ({t.recommendedDifficulty})
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Achievements Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Achievements &amp; Badges
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {unlockedSet.size} / {BADGES.length} unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {BADGES.map((badge) => {
            const unlocked = unlockedSet.has(badge.id);
            return (
              <div
                key={badge.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  unlocked
                    ? 'border-blue-500/50 bg-white dark:bg-slate-900'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      unlocked
                        ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                    }`}
                  >
                    {unlocked ? (
                      <BadgeIcon icon={badge.icon} className="w-5 h-5" />
                    ) : (
                      <Lock className="w-4 h-4" aria-hidden="true" />
                    )}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {unlocked ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {badge.title}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {badge.requirement}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Activities + Level Roadmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Recent Learning Activity
          </h2>
          {activities.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No activities recorded yet. Upload a document or complete a quiz to build your history.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {activities.slice(0, 10).map((act) => (
                <li key={act.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {act.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {act.kind} · {new Date(act.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  {act.xpDelta > 0 && (
                    <span className="font-mono tabular-nums text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                      +{act.xpDelta} XP
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
            10-Level Roadmap
          </h2>
          <ol className="space-y-2 text-xs">
            {LEVELS.map((lvl) => {
              const reached = stats.totalXp >= lvl.minXp;
              return (
                <li
                  key={lvl.level}
                  className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                    lvl.level === stats.level
                      ? 'bg-blue-600/10 text-blue-700 dark:text-blue-300 font-semibold'
                      : reached
                      ? 'text-slate-800 dark:text-slate-200'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  <span>
                    Lv.{lvl.level} {lvl.title}
                  </span>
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
