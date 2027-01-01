import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SectionScene } from './SectionScene';
import { CalendarCheck, CheckCircle2, Flame, Trophy, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getTodayKey } from '../utils/gamification';
import { evaluateAnswer, selectDailyChallengeQuestions } from '../utils/quizEngine';
import { canAdvance, canSubmitAnswer } from '../utils/quizFlow';
import { FormattedProse } from './FormattedProse';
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
  const [submittedIds, setSubmittedIds] = useState<Record<string, boolean>>({});
  const [startedAt, setStartedAt] = useState(0);
  const nextButtonRef = useRef<HTMLButtonElement>(null);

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
        <h1 className="type-h1 font-display font-bold theme-heading">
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
      <div className="section-banner card-3d max-w-2xl mx-auto rounded-3xl p-8 text-center space-y-5">
        <SectionScene view="daily" />
        <div className="mx-auto w-14 h-14 rounded-2xl icon-tile-3d flex items-center justify-center">
          <CalendarCheck className="w-7 h-7" aria-hidden="true" />
        </div>
        <h1 className="type-h1 font-display font-bold text-white">
          Your Daily Knowledge Challenge is Ready!
        </h1>
        <p className="text-sm text-white/85 max-w-md mx-auto">
          Five fresh questions pulled from different subjects for {todayKey}. Complete it to protect your {stats.streak}-day streak and earn bonus XP.
        </p>
        <button
          type="button"
          onClick={() => {
            setStarted(true);
            setIdx(0);
            setAnswers({});
            setSubmittedIds({});
            setStartedAt(Date.now());
          }}
          className="min-h-[46px] rounded-xl btn-theme px-6 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          Start Daily Challenge
        </button>
      </div>
    );
  }

  const q = questions[idx];
  const currentAnswer = answers[q.id];
  const isSubmitted = Boolean(submittedIds[q.id]);
  const isCorrect = isSubmitted ? evaluateAnswer(q, currentAnswer ?? '') : false;
  const canSubmit = canSubmitAnswer(q, currentAnswer, isSubmitted);
  const isLast = idx === questions.length - 1;
  const submitAnswer = () => {
    if (!canSubmit) return;
    setSubmittedIds((prev) => ({ ...prev, [q.id]: true }));
    window.requestAnimationFrame(() => nextButtonRef.current?.focus());
  };
  const goNext = () => {
    if (!canAdvance(isSubmitted)) return;
    if (isLast) void handleFinish();
    else setIdx((i) => Math.min(questions.length - 1, i + 1));
  };
  const matchMap =
    typeof currentAnswer === 'object' && currentAnswer !== null ? currentAnswer : {};
  const rightOptions =
    q.type === 'match' && q.matchPairs
      ? [...q.matchPairs.map((p) => p.right)].sort()
      : [];

  return (
    <div className="card-theme card-3d max-w-2xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>Question {idx + 1} of {questions.length}</span>
          <span>{q.topic}</span>
        </div>
        <div
          className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
          role="progressbar"
          aria-label={`Question ${idx + 1} of ${questions.length}`}
          aria-valuenow={idx + 1}
          aria-valuemin={1}
          aria-valuemax={questions.length}
        >
          <div
            className="h-full progress-theme transition-all duration-300"
            style={{ width: `${Math.round(((idx + 1) / questions.length) * 100)}%` }}
          />
        </div>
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
                disabled={isSubmitted}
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
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-slate-100"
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
        <div className="space-y-2.5" role="radiogroup" aria-label="Answer options">
          {q.options.map((opt) => {
            const selected = currentAnswer === opt;
            const isOptCorrect = opt === q.correctAnswer;
            let style =
              'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100';
            if (isSubmitted) {
              if (isOptCorrect) {
                style = 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
              } else if (selected) {
                style = 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
              }
            } else if (selected) {
              style = 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)] theme-accent-text dark:text-white/85';
            }
            return (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isSubmitted}
                onClick={() => {
                  // Selecting never advances; Submit Answer comes first.
                  if (!isSubmitted) setAnswers((prev) => ({ ...prev, [q.id]: opt }));
                }}
                className={`w-full min-h-[46px] rounded-xl border px-4 py-2.5 text-left text-sm font-medium transition-colors disabled:cursor-default ${style}`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      ) : (
        <input
          key={q.id}
          type="text"
          value={typeof currentAnswer === 'string' ? currentAnswer : ''}
          disabled={isSubmitted}
          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submitAnswer();
            }
          }}
          placeholder="Type your answer…"
          className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm text-slate-900 dark:text-slate-100"
        />
      )}
      {isSubmitted && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border p-4 text-sm ${
            isCorrect
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {isCorrect ? (
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <XCircle className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{isCorrect ? 'Correct!' : `Incorrect. Correct answer: ${q.correctAnswer}`}</span>
          </div>
          <FormattedProse content={q.explanation} compact className="mt-1.5 opacity-90" />
        </div>
      )}

      {!isSubmitted && (
        <p className="text-xs text-slate-500 dark:text-slate-400" role="status">
          {canSubmit
            ? 'Press Submit Answer to check your answer — then Next Question unlocks.'
            : q.type === 'match'
              ? 'Match every pair, then press Submit Answer to continue.'
              : 'Choose or type your answer, then press Submit Answer to continue.'}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={idx === 0}
          onClick={() => setIdx((i) => Math.max(0, i - 1))}
          className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          Previous
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={submitAnswer}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl btn-theme px-5 text-sm font-semibold text-white disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            {isSubmitted ? (
              <>
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Submitted
              </>
            ) : (
              'Submit Answer'
            )}
          </button>
          <button
            ref={nextButtonRef}
            type="button"
            disabled={!canAdvance(isSubmitted)}
            onClick={goNext}
            title={!isSubmitted ? 'Submit your answer first' : undefined}
            className={`min-h-[44px] rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-40 cursor-pointer disabled:cursor-default ${
              isLast ? 'bg-emerald-600 hover:bg-emerald-700' : 'btn-theme'
            }`}
          >
            {isLast ? 'Complete Challenge' : 'Next Question'}
          </button>
        </div>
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
      <div className="section-banner card-3d rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <SectionScene view="leaderboard" />
        <div>
          <h1 className="type-h1 font-display font-bold text-white">
            Leaderboard
          </h1>
          <p className="mt-1.5 type-body text-white/85">
            Opt-in community rankings displaying only display names and study scores — never private emails.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setView('profile')}
          className="self-start sm:self-auto min-h-[44px] text-xs font-semibold text-white underline underline-offset-2"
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
            className={`min-h-[44px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              sortBy === tab.id
                ? 'btn-theme text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="card-theme table-scroll rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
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
          <table className="w-full min-w-[24rem] sm:min-w-[34rem] text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3.5 px-5 font-medium">Rank</th>
                <th className="py-3.5 px-4 font-medium">Learner</th>
                <th className="hidden py-3.5 px-4 font-medium text-right sm:table-cell">Level</th>
                <th className="py-3.5 px-4 font-medium text-right">Total XP</th>
                <th className="hidden py-3.5 px-4 font-medium text-right md:table-cell">Weekly</th>
                <th className="py-3.5 px-4 font-medium text-right">Accuracy</th>
                <th className="py-3.5 px-5 font-medium text-right">Streak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sorted.map((entry, idx) => (
                <tr
                  key={entry.uid}
                  className={user?.uid === entry.uid ? 'bg-[color:var(--accent-soft)] dark:bg-[color:var(--accent-soft)]' : ''}
                >
                  <td className="py-3.5 px-5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    #{idx + 1}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    {entry.displayName}
                    {user?.uid === entry.uid ? ' (You)' : ''}
                  </td>
                  <td className="hidden py-3.5 px-4 font-mono tabular-nums text-right sm:table-cell">Lv.{entry.level}</td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-right font-semibold">
                    {entry.totalXp.toLocaleString()}
                  </td>
                  <td className="hidden py-3.5 px-4 font-mono tabular-nums text-right md:table-cell">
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
