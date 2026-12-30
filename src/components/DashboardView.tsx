import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  FileText,
  Flame,
  Layers,
  MessageSquareText,
  PlaySquare,
  Target,
  Trophy,
  Upload,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildPersonalizedRecommendations } from '../utils/gamification';
import { resolveSubmissionStatus } from '../utils/evaluationEngine';
import { CrystalAsset, triggerWaterRipple } from './CrystalVisuals';
import heroLiquidGlass from '../assets/images/hero_liquid_glass_study_1798623657569.jpg';
import iconYoutube3d from '../assets/images/icon_3d_youtube_learning_1798623656608.jpg';
import iconPdf3d from '../assets/images/icon_3d_pdf_crystal_1798623656916.jpg';
import iconTutor3d from '../assets/images/icon_3d_ai_tutor_1798623657776.jpg';
import iconMindmap3d from '../assets/images/icon_3d_mindmap_flow_1798623658336.jpg';
import iconQuiz3d from '../assets/images/icon_3d_quiz_flashcards_1798623657719.jpg';

export const DashboardView: React.FC = () => {
  const {
    user,
    profile,
    stats,
    attempts,
    activities,
    documents,
    youtubeItems,
    assignments,
    submissions,
    evaluations,
    notes,
    setView,
    launchQuizPreset,
  } = useApp();

  const uid = user?.uid || 'guest';
  const recs = useMemo(() => buildPersonalizedRecommendations(attempts), [attempts]);

  const dailyGoalMinutes = profile?.dailyGoalMinutes ?? 45;
  const todayKey = new Date().toISOString().slice(0, 10);
  const todayQuizMinutes = useMemo(() => {
    return attempts
      .filter((a) => a.createdAt.slice(0, 10) === todayKey)
      .reduce((sum, a) => sum + Math.max(1, Math.round(a.durationSeconds / 60)), 0);
  }, [attempts, todayKey]);
  const goalPct = Math.min(100, Math.round((todayQuizMinutes / Math.max(1, dailyGoalMinutes)) * 100));

  const assignmentsCompleted = useMemo(() => {
    return submissions.filter((s) => s.studentId === uid && s.status !== 'in_progress').length;
  }, [submissions, uid]);

  const upcomingDeadlines = useMemo(() => {
    return assignments
      .filter((a) => a.status === 'published')
      .map((a) => {
        const sub = submissions.find((s) => s.assignmentId === a.id && s.studentId === uid) ?? null;
        const hasEval = evaluations.some(
          (e) => e.assignmentId === a.id && e.studentId === uid && e.status === 'approved_released'
        );
        return { assignment: a, status: resolveSubmissionStatus(a, sub, hasEval) };
      })
      .filter((x) => x.status === 'available' || x.status === 'in_progress' || x.status === 'upcoming')
      .sort((a, b) => a.assignment.dueDate.localeCompare(b.assignment.dueDate))
      .slice(0, 4);
  }, [assignments, submissions, evaluations, uid]);

  const weeklyData = useMemo(() => {
    const days: Array<{ label: string; key: string; xp: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      days.push({
        label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        key: d.toISOString().slice(0, 10),
        xp: 0,
      });
    }
    for (const a of attempts) {
      const slot = days.find((d) => d.key === a.createdAt.slice(0, 10));
      if (slot) slot.xp += a.xpEarned;
    }
    return days;
  }, [attempts]);

  const quickActions = [
    { label: 'Upload PDF', desc: 'Summarize & chat', icon: Upload, asset: iconPdf3d, onClick: () => setView('documents') },
    { label: 'YouTube Learning', desc: 'Transcript, Q&A & map', icon: PlaySquare, asset: iconYoutube3d, onClick: () => setView('youtube') },
    { label: 'Ask AI Tutor', desc: 'Guided explanations', icon: MessageSquareText, asset: iconTutor3d, onClick: () => setView('tutor') },
    { label: 'Start Quiz', desc: 'Adaptive practice', icon: Zap, asset: iconQuiz3d, onClick: () => setView('quizzes') },
    { label: 'Open Flashcards', desc: 'Spaced repetition', icon: Layers, asset: iconMindmap3d, onClick: () => setView('flashcards') },
    { label: 'View Assignments', desc: 'Due tasks & marks', icon: ClipboardCheck, asset: undefined, onClick: () => setView('assignments') },
  ];

  const studyHours = (stats.totalStudyMinutes / 60).toFixed(1);

  return (
    <div className="space-y-7">
      {/* 3D Liquid Glass Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/95 dark:border-[#75CFF0]/30 shadow-[0_20px_48px_-16px_rgba(18,59,86,0.2)] dark:shadow-[0_20px_48px_-16px_rgba(3,12,22,0.62)] min-h-[210px] flex items-center">
        <img
          src={heroLiquidGlass}
          alt="Crystal liquid glass open study book with aqua droplets"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-95 dark:opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#F8FCFF]/95 via-[#F8FCFF]/85 to-[#DFF5FF]/20 dark:from-[#082032]/95 dark:via-[#0D2F47]/88 dark:to-[#123B56]/45"
        />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="max-w-xl">
            <p className="text-xs font-bold text-[#0D78AD] dark:text-[#75CFF0] uppercase tracking-wider">
              Welcome back{profile?.displayName ? `, ${profile.displayName}` : ''}
            </p>
            <h1 className="mt-1.5 font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#123B56] dark:text-white leading-tight">
              Your Liquid Glass Study Hub
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-200 max-w-lg">
              Stream instant summaries, learn verbatim from YouTube lectures, build interactive mind maps &amp; flowcharts, and track real mastery.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  triggerWaterRipple(e);
                  setView('youtube');
                }}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white cursor-pointer"
              >
                <PlaySquare className="w-4 h-4" aria-hidden="true" />
                Open YouTube Studio
              </button>
              <button
                type="button"
                onClick={() => setView('analytics')}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-white/95 dark:border-[#75CFF0]/35 bg-white/80 dark:bg-[#123B56]/75 px-4 text-xs font-semibold text-[#123B56] dark:text-white backdrop-blur-md hover:bg-[#DFF5FF] dark:hover:bg-[#184B6E] transition-colors cursor-pointer"
              >
                Full Analytics
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Level + Daily Goal Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl badge-3d-unlocked flex items-center justify-center text-[#1875AD] dark:text-[#87CEEB]">
                <Trophy className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Level {stats.level} — {stats.levelTitle}
                </h2>
                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {stats.totalXp.toLocaleString()} XP total
                  {stats.xpToNext > 0 ? ` · ${stats.xpToNext.toLocaleString()} XP to next level` : ' · Max level reached'}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#DDF3FF]/70 dark:bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
              <Flame className="w-3.5 h-3.5 text-[#E63946]" aria-hidden="true" />
              {stats.streak} day streak
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
            <div className="h-full progress-sky rounded-full transition-all duration-500" style={{ width: `${stats.levelProgress}%` }} />
          </div>
        </div>

        <div className="lg:col-span-5 lg:border-l lg:border-slate-200/80 lg:dark:border-slate-800 lg:pl-6 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
              <Target className="w-3.5 h-3.5 text-[#1875AD] dark:text-[#87CEEB]" aria-hidden="true" />
              Daily Study Goal
            </span>
            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {todayQuizMinutes} / {dailyGoalMinutes} min ({goalPct}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
            <div className="h-full progress-sky rounded-full transition-all duration-500" style={{ width: `${goalPct}%` }} />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Adjust your daily target anytime in Profile &amp; Settings.
          </p>
        </div>
      </section>

      {/* 6 Quick Action Buttons */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.label}
                type="button"
                onClick={qa.onClick}
                className="card-3d rounded-2xl border border-white/95 dark:border-[#75CFF0]/25 bg-white dark:bg-slate-900 p-4 text-left hover:border-[#75CFF0] transition-colors flex flex-col gap-2.5 cursor-pointer"
              >
                {qa.asset ? (
                  <CrystalAsset
                    src={qa.asset}
                    alt={`${qa.label} 3D crystal icon`}
                    fallback={<Icon className="w-5 h-5" aria-hidden="true" />}
                    className="w-11 h-11"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#DFF5FF] to-[#75CFF0]/50 dark:from-[#123B56] dark:to-[#0D78AD]/60 border border-white/90 dark:border-[#75CFF0]/30 text-[#0D78AD] dark:text-[#75CFF0] flex items-center justify-center shadow-sm">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-[#123B56] dark:text-white leading-tight">{qa.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">{qa.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Real KPI Grid */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Study Hours', value: `${studyHours}h` },
          { label: 'Documents Processed', value: documents.length },
          { label: 'Videos Studied', value: youtubeItems.length },
          { label: 'Saved Notes', value: notes.length },
          { label: 'Quizzes Taken', value: stats.quizzesCompleted },
          { label: 'Avg Accuracy', value: `${stats.accuracy}%` },
          { label: 'Assignments Done', value: assignmentsCompleted },
          { label: 'Flashcards Learned', value: stats.cardsLearned },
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

      {/* Weekly Activity + Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Weekly XP Activity
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {stats.weeklyXp.toLocaleString()} XP this week
            </span>
          </div>
          {attempts.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No quiz activity recorded yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                Complete your first quiz to see real weekly XP trends here. We never show placeholder statistics.
              </p>
              <button
                type="button"
                onClick={() => setView('quizzes')}
                className="mt-4 min-h-[38px] rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Start First Quiz
              </button>
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#89ABC6" opacity={0.28} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#4F6E8B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4F6E8B' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #B8E3F5',
                      background: 'rgba(255,255,255,0.94)',
                    }}
                  />
                  <Bar dataKey="xp" name="XP" fill="#1875AD" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#E63946]" aria-hidden="true" />
              Upcoming Deadlines
            </h2>
            <button
              type="button"
              onClick={() => setView('assignments')}
              className="text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB] hover:underline"
            >
              View all
            </button>
          </div>
          {upcomingDeadlines.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No pending assignment deadlines
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Join a class using your teacher&apos;s join code in Assignments to track deadlines here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingDeadlines.map(({ assignment, status }) => (
                <li key={assignment.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {assignment.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {assignment.subject} · Due {new Date(assignment.dueDate).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[#DDF3FF] dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold capitalize text-[#1875AD] dark:text-[#87CEEB]">
                    {status.replace('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Strong/Weak Subjects + Recent Materials/Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Focus Areas &amp; Recommendations
          </h2>
          {recs.allTopics.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Take a few subject quizzes to automatically identify your strongest and weakest topics.
            </p>
          ) : (
            <div className="space-y-3">
              {recs.allTopics.slice(0, 5).map((t) => (
                <div
                  key={`${t.subjectId}-${t.topic}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {t.topic} <span className="font-normal text-slate-500">· {t.subjectName}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.reason}</p>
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
                    className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
                      t.status === 'weak'
                        ? 'bg-[#E63946]/12 text-[#E63946]'
                        : t.status === 'strong'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                        : 'bg-[#DDF3FF] text-[#1875AD] dark:bg-slate-800 dark:text-[#87CEEB]'
                    }`}
                  >
                    {t.accuracy}% · Practice
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Activity &amp; Materials
            </h2>
            <button
              type="button"
              onClick={() => setView('documents')}
              className="text-xs font-semibold text-[#1875AD] dark:text-[#87CEEB] hover:underline"
            >
              Documents ({documents.length})
            </button>
          </div>
          {activities.length === 0 && documents.length === 0 ? (
            <div className="text-center py-6 space-y-2">
              <FileText className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" aria-hidden="true" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload a PDF, study a YouTube lecture, or start a quiz to populate your live activity feed.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {activities.slice(0, 6).map((act) => (
                <li key={act.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {act.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                      {act.kind.replace('_', ' ')} · {new Date(act.createdAt).toLocaleDateString()}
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
      </div>
    </div>
  );
};
