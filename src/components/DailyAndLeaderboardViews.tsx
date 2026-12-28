import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, CheckCircle2, Flame, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getTodayKey } from '../utils/gamification';
import { evaluateAnswer, selectDailyChallengeQuestions } from '../utils/quizEngine';
import { fetchLeaderboard } from '../services/storageService';
import type { LeaderboardEntry } from '../types';

export const DailyChallengeView: React.FC = () => {
  const { dailyRecords, recordQuizCompletion, stats } = useApp();
  const todayKey = getTodayKey();
  const completedRecord = dailyRecords.find((r) => r.dateKey === todayKey);

  const questions = useMemo(() => selectDailyChallengeQuestions(todayKey, 5), [todayKey]);
  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | Record<string, string>>>({});
  const [startedAt, setStartedAt] = useState(0);

  const handleFinish = async () => {
    const correct = questions.reduce(
      (sum, q) => sum + (evaluateAnswer(q, answers[q.id] ?? '') ? 1 : 0),
      0
    );
    await recordQuizCompletion({
      subjectId: 'daily_mix',
      subjectName: 'Daily Challenge',
      topic: todayKey,
      difficulty: 'intermediate',
      totalQuestions: questions.length,
      correctCount: correct,
      durationSeconds: Math.max(5, Math.round((Date.now() - startedAt) / 1000)),
      questionIds: questions.map((q) => q.id),
      isDailyChallenge: true,
    });
    setStarted(false);
  };

  if (completedRecord && !started) {
    return (
      <div className="max-w-2xl mx-auto rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
          <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Today&apos;s Challenge Completed
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
          You scored {completedRecord.correctCount} / {completedRecord.totalQuestions} and earned +{completedRecord.xpEarned} XP.
          Current streak: {stats.streak} day{stats.streak === 1 ? '' : 's'}.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Return tomorrow ({todayKey} completed) for a fresh multi-subject challenge.
        </p>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="max-w-2xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
          <CalendarCheck className="w-7 h-7" aria-hidden="true" />
        </div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Your Daily Knowledge Challenge is Ready!
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Five fresh questions pulled from different subjects for {todayKey}. Complete it to protect your {stats.streak}-day streak and earn bonus XP.
        </p>
        <button
          type="button"
          onClick={() => {
            setStarted(true);
            setIdx(0);
            setAnswers({});
            setStartedAt(Date.now());
          }}
          className="min-h-[46px] rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
        >
          Start Daily Challenge
        </button>
      </div>
    );
  }

  const q = questions[idx];
  const currentAnswer = answers[q.id];
  const matchMap =
    typeof currentAnswer === 'object' && currentAnswer !== null ? currentAnswer : {};
  const rightOptions =
    q.type === 'match' && q.matchPairs
      ? [...q.matchPairs.map((p) => p.right)].sort()
      : [];

  return (
    <div className="max-w-2xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        <span>Question {idx + 1} of {questions.length}</span>
        <span>{q.topic}</span>
      </div>
      <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
        {q.prompt}
      </h2>
      {q.type === 'match' && q.matchPairs ? (
        <div className="space-y-3">
          {q.matchPairs.map((pair) => (
            <div
              key={pair.left}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5"
            >
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {pair.left}
              </span>
              <select
                aria-label={`Match for ${pair.left}`}
                value={matchMap[pair.left] || ''}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [q.id]: {
                      ...(typeof prev[q.id] === 'object' && prev[q.id] !== null
                        ? (prev[q.id] as Record<string, string>)
                        : {}),
                      [pair.left]: e.target.value,
                    },
                  }))
                }
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="">Select match…</option>
                {rightOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      ) : q.options && q.options.length > 0 ? (
        <div className="space-y-2.5">
          {q.options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
              className={`w-full min-h-[46px] rounded-xl border px-4 py-2.5 text-left text-sm font-medium transition-colors ${
                currentAnswer === opt
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      ) : (
        <input
          key={q.id}
          type="text"
          value={typeof currentAnswer === 'string' ? currentAnswer : ''}
          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
          placeholder="Type your answer…"
          className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm text-slate-900 dark:text-slate-100"
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={idx === 0}
          onClick={() => setIdx((i) => Math.max(0, i - 1))}
          className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
        >
          Previous
        </button>
        {idx < questions.length - 1 ? (
          <button
            type="button"
            onClick={() => setIdx((i) => i + 1)}
            className="min-h-[44px] rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Next Question
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Complete Challenge
          </button>
        )}
      </div>
    </div>
  );
};

export const LeaderboardView: React.FC = () => {
  const { user, setView } = useApp();
  const [sortBy, setSortBy] = useState<'totalXp' | 'weeklyXp' | 'accuracy' | 'streak'>('totalXp');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchLeaderboard()
      .then((rows) => {
        if (active) setEntries(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sorted = useMemo(() => {
    return [...entries].sort((a, b) => (b[sortBy] ?? 0) - (a[sortBy] ?? 0));
  }, [entries, sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            Leaderboard
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Opt-in community rankings displaying only display names and study scores — never private emails.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setView('profile')}
          className="self-start sm:self-auto text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
        >
          Manage privacy settings
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-200/60 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        {[
          { id: 'totalXp' as const, label: 'Total XP' },
          { id: 'weeklyXp' as const, label: 'Weekly XP' },
          { id: 'accuracy' as const, label: 'Accuracy' },
          { id: 'streak' as const, label: 'Streak' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSortBy(tab.id)}
            className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              sortBy === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        {loading ? (
          <p className="p-8 text-sm text-slate-500 text-center">Loading rankings…</p>
        ) : sorted.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Trophy className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Be the first on the leaderboard
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in and complete a quiz with leaderboard visibility enabled in Settings to appear here.
            </p>
          </div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3.5 px-5 font-medium">Rank</th>
                <th className="py-3.5 px-4 font-medium">Learner</th>
                <th className="py-3.5 px-4 font-medium text-right">Level</th>
                <th className="py-3.5 px-4 font-medium text-right">Total XP</th>
                <th className="py-3.5 px-4 font-medium text-right">Weekly</th>
                <th className="py-3.5 px-4 font-medium text-right">Accuracy</th>
                <th className="py-3.5 px-5 font-medium text-right">Streak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sorted.map((entry, idx) => (
                <tr
                  key={entry.uid}
                  className={user?.uid === entry.uid ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''}
                >
                  <td className="py-3.5 px-5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    #{idx + 1}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    {entry.displayName}
                    {user?.uid === entry.uid ? ' (You)' : ''}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-right">Lv.{entry.level}</td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-right font-semibold">
                    {entry.totalXp.toLocaleString()}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-right">
                    {entry.weeklyXp.toLocaleString()}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-right">{entry.accuracy}%</td>
                  <td className="py-3.5 px-5 font-mono tabular-nums text-right">
                    <span className="inline-flex items-center gap-1 justify-end">
                      <Flame className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                      {entry.streak}d
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
