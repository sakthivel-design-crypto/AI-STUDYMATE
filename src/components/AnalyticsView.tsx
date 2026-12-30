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
import { useApp } from '../context/AppContext';
import { buildPersonalizedRecommendations } from '../utils/gamification';

export const AnalyticsView: React.FC = () => {
  const { user, stats, attempts, evaluations, setView, launchQuizPreset } = useApp();
  const uid = user?.uid || 'guest';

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
    return chronological.slice(-14).map((a, idx) => {
      runningXp += a.xpEarned;
      return {
        session: `#${idx + 1}`,
        accuracy: a.accuracy,
        xp: runningXp,
      };
    });
  }, [attempts]);

  const weeklyData = useMemo(() => {
    const days: Array<{ label: string; key: string; xp: number; minutes: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      days.push({
        label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        key: d.toISOString().slice(0, 10),
        xp: 0,
        minutes: 0,
      });
    }
    for (const a of attempts) {
      const slot = days.find((d) => d.key === a.createdAt.slice(0, 10));
      if (slot) {
        slot.xp += a.xpEarned;
        slot.minutes += Math.max(1, Math.round(a.durationSeconds / 60));
      }
    }
    return days;
  }, [attempts]);

  const releasedAssignments = useMemo(
    () => evaluations.filter((e) => e.studentId === uid && e.status === 'approved_released'),
    [evaluations, uid]
  );
  const avgAssignmentPct = useMemo(() => {
    if (releasedAssignments.length === 0) return 0;
    const sum = releasedAssignments.reduce(
      (acc, e) => acc + (e.totalMax > 0 ? (e.totalAwarded / e.totalMax) * 100 : 0),
      0
    );
    return Math.round(sum / releasedAssignments.length);
  }, [releasedAssignments]);

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Performance Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Real accuracy trends, study time, subject mastery, assignment performance, and weak-topic insights.
        </p>
      </div>

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Overall Quiz Accuracy', value: `${stats.accuracy}%` },
          { label: 'Assignment Avg Score', value: releasedAssignments.length ? `${avgAssignmentPct}%` : '—' },
          { label: 'Total Study Minutes', value: `${stats.totalStudyMinutes} min` },
          { label: 'Perfect Quiz Scores', value: stats.perfectScores },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
              {kpi.value}
            </p>
          </div>
        ))}
      </section>

      {attempts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            No analytics data yet
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Complete a quiz or receive a released assignment evaluation to unlock interactive charts. We never fabricate statistics.
          </p>
          <button
            type="button"
            onClick={() => setView('quizzes')}
            className="min-h-[42px] rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Take Your First Quiz
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Weekly XP Earned</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#89ABC6" opacity={0.28} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#4F6E8B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4F6E8B' }} />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #B8E3F5' }} />
                  <Bar dataKey="xp" name="XP" fill="#1875AD" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Subject-wise Accuracy (%)</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#89ABC6" opacity={0.28} />
                  <XAxis dataKey="subject" tick={{ fontSize: 11, fill: '#4F6E8B' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#4F6E8B' }} />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #B8E3F5' }} />
                  <Bar dataKey="accuracy" name="Accuracy %" fill="#87CEEB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Accuracy Trend</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#89ABC6" opacity={0.28} />
                  <XAxis dataKey="session" tick={{ fontSize: 12, fill: '#4F6E8B' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#4F6E8B' }} />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #B8E3F5' }} />
                  <Line type="monotone" dataKey="accuracy" name="Accuracy %" stroke="#E63946" strokeWidth={2.5} dot={{ r: 3.5, fill: '#FFFFFF', stroke: '#E63946', strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Cumulative XP Growth</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#89ABC6" opacity={0.28} />
                  <XAxis dataKey="session" tick={{ fontSize: 12, fill: '#4F6E8B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4F6E8B' }} />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #B8E3F5' }} />
                  <Area type="monotone" dataKey="xp" name="Total XP" stroke="#1875AD" fill="#87CEEB" fillOpacity={0.35} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {recs.allTopics.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            Strong &amp; Weak Topic Recommendations
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recs.allTopics.map((t) => (
              <div
                key={`${t.subjectId}-${t.topic}`}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t.topic} <span className="font-normal text-xs text-slate-500">· {t.subjectName}</span>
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
                  className="self-start sm:self-auto text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB] hover:underline"
                >
                  Practice ({t.recommendedDifficulty})
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
