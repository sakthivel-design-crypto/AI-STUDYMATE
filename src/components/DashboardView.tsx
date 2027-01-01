import React, { useMemo } from 'react';
import { SectionScene } from './SectionScene';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Camera,
  ClipboardList,
  Clock,
  FerrisWheel,
  FileText,
  Flame,
  GraduationCap,
  IdCard,
  Lamp,
  Layers,
  NotebookPen,
  Play,
  Rocket,
  Sparkles,
  Sunrise,
  Target,
  Timer,
  Trophy,
  Video,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { roleLabel } from '../utils/userRole';
import { getSubjectById } from '../data/subjects';
import type { ActivityEntry, AppView } from '../types';
import youtubeIconImg from '../assets/images/icon_3d_youtube_learning_1798623656608.jpg';
import tutorIconImg from '../assets/images/icon_3d_ai_tutor_1798623657776.jpg';
import quizIconImg from '../assets/images/icon_3d_quiz_flashcards_1798623657719.jpg';
import mindmapIconImg from '../assets/images/icon_3d_mindmap_flow_1798623658336.jpg';

/* ------------------------------------------------------------------ */
/* Local helpers                                                       */
/* ------------------------------------------------------------------ */

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diffMs = Date.now() - then;
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDueDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function daysUntil(iso: string): number {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return Number.NaN;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTarget = new Date(target);
  startOfTarget.setHours(0, 0, 0, 0);
  return Math.round((startOfTarget.getTime() - startOfToday.getTime()) / 86400000);
}

function dueLabel(iso: string): string {
  const days = daysUntil(iso);
  if (Number.isNaN(days)) return '';
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `In ${days} days`;
}

const ACTIVITY_LABELS: Record<ActivityEntry['kind'], string> = {
  quiz: 'Quiz',
  document: 'Document',
  summary: 'Summary',
  chat: 'Chat',
  flashcard: 'Flashcards',
  daily: 'Daily challenge',
  level_up: 'Level up',
  badge: 'Badge',
  youtube: 'YouTube',
  note: 'Note',
  assignment: 'Assignment',
  tutor: 'AI Tutor',
};

interface QuickAction {
  label: string;
  description: string;
  view: AppView;
  image?: string;
  imageAlt?: string;
  icon: LucideIcon;
  /** Vivid tile palette + hue grade so photos never look grey/washed. */
  c1: string;
  c2: string;
  hue: number;
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    label: 'Documents',
    description: 'Summaries & PDF Q&A',
    view: 'documents',
    icon: FileText,
    c1: '#a78bfa', c2: '#6d28d9', hue: 68,
  },
  {
    label: 'YouTube',
    description: 'Notes from lectures',
    view: 'youtube',
    image: youtubeIconImg,
    imageAlt: '3D YouTube learning icon',
    icon: Play,
    c1: '#fb7185', c2: '#be123c', hue: 148,
  },
  {
    label: 'AI Tutor',
    description: 'Step-by-step help',
    view: 'tutor',
    image: tutorIconImg,
    imageAlt: '3D AI tutor icon',
    icon: Bot,
    c1: '#2dd4bf', c2: '#0f766e', hue: -12,
  },
  {
    label: 'Quizzes',
    description: 'Test & earn XP',
    view: 'quizzes',
    image: quizIconImg,
    imageAlt: '3D quiz and flashcards icon',
    icon: Target,
    c1: '#fbbf24', c2: '#b45309', hue: -158,
  },
  {
    label: 'Flashcards',
    description: 'Spaced repetition',
    view: 'flashcards',
    image: mindmapIconImg,
    imageAlt: '3D mind map flow icon',
    icon: Layers,
    c1: '#f472b6', c2: '#a21caf', hue: 108,
  },
  {
    label: 'Planner',
    description: 'Goals, exams & schedule',
    view: 'planner',
    icon: CalendarDays,
    c1: '#818cf8', c2: '#4338ca', hue: 42,
  },
];

/* v9: feature widgets moved to their own "More Tools" sections; the
   dashboard keeps only these small entry cards linking to them. */
interface MoreTool {
  label: string;
  description: string;
  view: AppView;
  icon: LucideIcon;
  c1: string;
  c2: string;
}

const MORE_TOOLS: MoreTool[] = [
  {
    label: 'Photo Doubt Solver',
    description: 'Snap a question, get steps',
    view: 'photo-doubt',
    icon: Camera,
    c1: '#22d3ee', c2: '#0e7490',
  },
  {
    label: 'Spin & Learn',
    description: 'Daily wheel & rewards',
    view: 'spin-learn',
    icon: FerrisWheel,
    c1: '#f472b6', c2: '#be185d',
  },
  {
    label: 'Focus Timer',
    description: 'Pomodoro study sprints',
    view: 'focus-timer',
    icon: Timer,
    c1: '#2dd4bf', c2: '#0f766e',
  },
  {
    label: 'Exam Countdown',
    description: 'Days left & revision plan',
    view: 'exam-countdown',
    icon: CalendarClock,
    c1: '#fb923c', c2: '#dc2626',
  },
  {
    label: 'Progress Card',
    description: 'Share level, XP & streak',
    view: 'progress-card',
    icon: IdCard,
    c1: '#60a5fa', c2: '#db2777',
  },
  {
    label: 'Study Timetable',
    description: 'AI plan until your exam',
    view: 'timetable',
    icon: CalendarRange,
    c1: '#818cf8', c2: '#0891b2',
  },
];

interface DeadlineItem {
  id: string;
  title: string;
  subject: string;
  dateIso: string;
  kind: 'assignment' | 'exam';
}

interface DayXp {
  key: string;
  label: string;
  xp: number;
  isToday: boolean;
}

/* ------------------------------------------------------------------ */
/* DashboardView                                                       */
/* ------------------------------------------------------------------ */

export const DashboardView: React.FC = () => {
  const {
    profile,
    user,
    role,
    stats,
    documents,
    attempts,
    activities,
    assignments,
    enrollments,
    youtubeItems,
    notes,
    flashcardSets,
    planner,
    setView,
    setActiveDocId,
    openAuthModal,
    displayName: effectiveName,
    dailyGoalMinutes: effectiveGoal,
  } = useApp();

  const displayName = effectiveName || 'Learner';
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const dailyGoalMinutes = effectiveGoal;

  /* Today's quiz minutes — the only per-day study time we actually log. */
  const todayQuizMinutes = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const seconds = attempts
      .filter((attempt) => new Date(attempt.createdAt).getTime() >= startOfToday.getTime())
      .reduce((sum, attempt) => sum + attempt.durationSeconds, 0);
    return Math.round(seconds / 60);
  }, [attempts]);
  const dailyGoalPercent =
    dailyGoalMinutes > 0
      ? Math.min(100, Math.round((todayQuizMinutes / dailyGoalMinutes) * 100))
      : 0;

  /* Last-7-days XP bars, summed from the real activity log. */
  const weekBars = useMemo<DayXp[]>(() => {
    const days: DayXp[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date();
      day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - offset);
      const nextDay = new Date(day);
      nextDay.setDate(nextDay.getDate() + 1);
      const xp = activities
        .filter((activity) => {
          const at = new Date(activity.createdAt).getTime();
          return at >= day.getTime() && at < nextDay.getTime();
        })
        .reduce((sum, activity) => sum + Math.max(0, activity.xpDelta), 0);
      days.push({
        key: day.toISOString(),
        label: day.toLocaleDateString(undefined, { weekday: 'narrow' }),
        xp,
        isToday: offset === 0,
      });
    }
    return days;
  }, [activities]);
  const maxDayXp = Math.max(1, ...weekBars.map((day) => day.xp));
  const weekActivityXp = weekBars.reduce((sum, day) => sum + day.xp, 0);

  /* Upcoming deadlines: future assignments + planner exams, soonest first. */
  const now = Date.now();
  const openAssignments = assignments.filter(
    (assignment) =>
      assignment.status !== 'closed' && new Date(assignment.dueDate).getTime() >= now
  );
  const overdueCount = assignments.filter(
    (assignment) =>
      assignment.status === 'published' && new Date(assignment.dueDate).getTime() < now
  ).length;
  const deadlines = useMemo<DeadlineItem[]>(() => {
    const assignmentItems: DeadlineItem[] = assignments
      .filter(
        (assignment) =>
          assignment.status !== 'closed' &&
          new Date(assignment.dueDate).getTime() >= Date.now()
      )
      .map((assignment) => ({
        id: `assignment-${assignment.id}`,
        title: assignment.title,
        subject: assignment.subject,
        dateIso: assignment.dueDate,
        kind: 'assignment' as const,
      }));
    const examItems: DeadlineItem[] = planner.exams
      .filter((exam) => daysUntil(exam.examDate) >= 0)
      .map((exam) => ({
        id: `exam-${exam.id}`,
        title: exam.title,
        subject: exam.subject,
        dateIso: exam.examDate,
        kind: 'exam' as const,
      }));
    return [...assignmentItems, ...examItems]
      .sort((a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime())
      .slice(0, 6);
  }, [assignments, planner.exams]);

  const recentActivities = [...activities]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 8);
  const recentDocuments = [...documents]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 3);
  const recentEnrollments = [...enrollments]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 3);
  const hasContinueLearning = recentDocuments.length > 0 || recentEnrollments.length > 0;

  const studyHours = stats.totalStudyMinutes / 60;
  const statCards: Array<{
    label: string;
    value: string;
    hint: string;
    icon: LucideIcon;
    view: AppView;
  }> = [
    {
      label: 'Study time',
      value:
        stats.totalStudyMinutes >= 60
          ? `${studyHours.toFixed(1)} hrs`
          : `${stats.totalStudyMinutes} min`,
      hint: `${stats.totalStudyMinutes.toLocaleString()} minutes logged in total`,
      icon: Clock,
      view: 'analytics',
    },
    {
      label: 'Documents',
      value: documents.length.toLocaleString(),
      hint: documents.length > 0 ? 'In your PDF library' : 'Upload your first PDF',
      icon: FileText,
      view: 'documents',
    },
    {
      label: 'Videos studied',
      value: youtubeItems.length.toLocaleString(),
      hint: youtubeItems.length > 0 ? 'In your YouTube library' : 'Learn from a lecture video',
      icon: Video,
      view: 'youtube',
    },
    {
      label: 'Notes',
      value: notes.length.toLocaleString(),
      hint: notes.length > 0 ? 'Saved in your notebook' : 'Capture your first note',
      icon: NotebookPen,
      view: 'notes',
    },
    {
      label: 'Quizzes done',
      value: stats.quizzesCompleted.toLocaleString(),
      hint: `${stats.perfectScores.toLocaleString()} perfect score${stats.perfectScores === 1 ? '' : 's'}`,
      icon: Target,
      view: 'quizzes',
    },
    {
      label: 'Accuracy',
      value: stats.questionsAttempted > 0 ? `${stats.accuracy}%` : '—',
      hint:
        stats.questionsAttempted > 0
          ? `${stats.correctAnswers.toLocaleString()} of ${stats.questionsAttempted.toLocaleString()} correct`
          : 'No questions answered yet',
      icon: BarChart3,
      view: 'analytics',
    },
    {
      label: 'Open assignments',
      value: openAssignments.length.toLocaleString(),
      hint:
        overdueCount > 0
          ? `${overdueCount} overdue — check them soon`
          : openAssignments.length > 0
            ? 'Upcoming and not yet due'
            : 'Nothing due right now',
      icon: ClipboardList,
      view: 'assignments',
    },
    {
      label: 'Flashcards',
      value: flashcardSets.length.toLocaleString(),
      hint: `${stats.cardsLearned.toLocaleString()} card${stats.cardsLearned === 1 ? '' : 's'} learned across sets`,
      icon: Layers,
      view: 'flashcards',
    },
  ];

  const openDocument = (docId: string): void => {
    setActiveDocId(docId);
    setView('documents');
  };

  return (
    <div className="dash-root page-enter-3d mx-auto w-full max-w-7xl space-y-4 sm:space-y-6 lg:space-y-8">
      {/* -------------------------------------------------------- Header */}
      <header
        className="section-banner relative overflow-hidden rounded-3xl p-4 sm:p-6"
        style={{
          backgroundImage:
            'radial-gradient(26rem 15rem at 92% -30%, rgba(245,158,11,0.55), transparent 60%), radial-gradient(22rem 14rem at -6% 120%, rgba(219,39,119,0.35), transparent 60%), linear-gradient(105deg, #2563eb, #7c3aed 58%, #d97706 130%)',
        }}
      >
        <SectionScene view="dashboard" />
        {/* Compact animated 3D study art — decorative float only, no tilt. */}
        <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-[radial-gradient(circle_at_32%_28%,rgba(255,255,255,0.85),rgba(245,158,11,0.55)_55%,transparent_72%)] opacity-80" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full border-[12px] border-white/15" />
        <div className="relative flex items-center gap-3 sm:gap-5">
          <div className="min-w-0 flex-1">
            <p className="type-eyebrow flex items-center gap-1.5 text-white/85">
              <Sunrise className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{todayLabel}</span>
            </p>
            <h1 className="type-h1 font-display mt-1 font-extrabold text-white">
              Welcome back, {displayName}
            </h1>
            <p className="mt-1.5 type-body text-white/90">
              {stats.streak > 0
                ? `You're on a ${stats.streak}-day streak — one session today keeps it going.`
                : 'Start a session today to begin your streak.'}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:mt-3.5 sm:gap-2">
              <span
                aria-label={`Workspace role: ${roleLabel(role)}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-extrabold text-white ring-1 ring-white/35 backdrop-blur"
              >
                <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                {roleLabel(role)}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-extrabold text-white ring-1 ring-white/35 backdrop-blur">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                {stats.streak}-day streak
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-extrabold text-white ring-1 ring-white/35 backdrop-blur">
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                Goal {todayQuizMinutes}/{dailyGoalMinutes} min
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-extrabold text-white ring-1 ring-white/35 backdrop-blur">
                <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                Level {stats.level} · {stats.totalXp.toLocaleString()} XP
              </span>
              <button
                type="button"
                onClick={() => setView('daily')}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[color:var(--accent-ink)] shadow-lg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                Daily Challenge
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={() =>
                    openAuthModal('Sign in to sync your documents, XP and progress across devices.')
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#0B1020]/35 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/35 backdrop-blur transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Guest mode — sign in to sync
                </button>
              )}
            </div>
          </div>
          {/* Floating study-desk cluster: book, grad-cap, rocket, lamp, quiz/flashcard tiles */}
          <div aria-hidden="true" className="dash-hero-art relative h-24 w-[4.75rem] shrink-0 sm:h-36 sm:w-56">
            <span
              className="dash-art-tile"
              style={{
                left: '30%', top: '16%', width: 74, height: 74,
                ['--art-rot' as string]: '-8deg',
                backgroundImage: 'radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, #2563eb, #7c3aed)',
              }}
            >
              <BookOpen className="h-9 w-9" aria-hidden="true" />
            </span>
            <span
              className="dash-art-tile"
              style={{
                left: '0%', top: '0%', width: 48, height: 48, animationDelay: '-1.8s',
                ['--art-rot' as string]: '9deg',
                backgroundImage: 'radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, #f59e0b, #ea580c)',
              }}
            >
              <GraduationCap className="h-6 w-6" aria-hidden="true" />
            </span>
            <span
              className="dash-art-tile"
              style={{
                right: '0%', top: '4%', width: 46, height: 46, animationDelay: '-3.4s',
                ['--art-rot' as string]: '11deg',
                backgroundImage: 'radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, #db2777, #7c3aed)',
              }}
            >
              <Rocket className="h-6 w-6" aria-hidden="true" />
            </span>
            <span
              className="dash-art-tile dash-art-tile-wide"
              style={{
                left: '2%', bottom: '2%', width: 44, height: 44, animationDelay: '-2.6s',
                ['--art-rot' as string]: '-10deg',
                backgroundImage: 'radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, #0d9488, #0891b2)',
              }}
            >
              <Lamp className="h-6 w-6" aria-hidden="true" />
            </span>
            <span
              className="dash-art-tile"
              style={{
                right: '4%', bottom: '0%', width: 44, height: 44, animationDelay: '-4.6s',
                ['--art-rot' as string]: '8deg',
                backgroundImage: 'radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, #c026d3, #db2777)',
              }}
            >
              <Layers className="h-6 w-6" aria-hidden="true" />
            </span>
            <span
              className="dash-art-tile dash-art-tile-wide"
              style={{
                left: '44%', bottom: '-2%', width: 38, height: 38, animationDelay: '-0.9s',
                ['--art-rot' as string]: '-6deg',
                backgroundImage: 'radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, #d97706, #f59e0b)',
              }}
            >
              <Target className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
        </div>
      </header>

      {/* ------------------------------------------- Level / streak / goal */}
      <section
        aria-label="Level, streak and daily goal"
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 lg:gap-5"
      >
        <article className="liquid-glass card-3d relative col-span-2 overflow-hidden rounded-3xl border border-white/40 p-4 shadow-lg dark:border-white/10 sm:rounded-[1.75rem] sm:p-6 lg:col-span-1">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[color:var(--accent-soft)] blur-3xl dark:bg-[color:var(--accent-soft)]"
          />
          <div className="relative">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Your level
              </p>
              <span className="badge-3d-unlocked inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold text-white">
                <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                Level {stats.level}
              </span>
            </div>
            <p className="font-display mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white sm:mt-3 sm:text-3xl">
              {stats.levelTitle}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {stats.totalXp.toLocaleString()} XP total
              {stats.xpToNext > 0
                ? ` · ${stats.xpToNext.toLocaleString()} XP to Level ${stats.level + 1}`
                : ' · highest level reached'}
            </p>
            <div
              className="mt-3 h-3 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10 sm:mt-5 sm:h-3.5"
              role="progressbar"
              aria-valuenow={stats.levelProgress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Level progress: ${stats.levelProgress}%`}
            >
              <div
                className="progress-theme h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.min(100, Math.max(0, stats.levelProgress))}%` }}
              />
            </div>
            <p className="mt-2 text-right text-xs font-bold theme-accent-text">
              {stats.levelProgress}% of this level
            </p>
          </div>
        </article>

        <article className="landing-glass-card card-3d rounded-3xl border border-white/40 p-4 shadow-md dark:border-white/10 sm:rounded-[1.75rem] sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Study streak
              </p>
              <p className="font-display mt-1.5 text-[1.7rem] font-extrabold leading-none text-slate-900 dark:text-white sm:mt-3 sm:text-4xl">
                {stats.streak}
                <span className="ml-1.5 text-sm font-bold text-slate-500 dark:text-slate-400 sm:ml-2 sm:text-lg">
                  {stats.streak === 1 ? 'day' : 'days'}
                </span>
              </p>
            </div>
            <span className="glow-sky animate-float flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d text-white sm:h-14 sm:w-14 sm:rounded-2xl">
              <Flame className="h-5 w-5 sm:h-7 sm:w-7" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 line-clamp-2 text-xs leading-snug text-slate-500 dark:text-slate-400 sm:mt-3 sm:line-clamp-none sm:text-sm sm:leading-relaxed">
            {stats.streak > 0
              ? 'Complete a quiz or the daily challenge today to extend it.'
              : 'No streak yet — finish one quiz today and day one is yours.'}
          </p>
          <button
            type="button"
            onClick={() => setView('achievements')}
            className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold theme-accent-text hover:underline sm:mt-4 sm:text-sm"
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            {stats.unlockedBadges.length} badge{stats.unlockedBadges.length === 1 ? '' : 's'}{' '}
            unlocked
          </button>
        </article>

        <article className="landing-glass-card card-3d rounded-3xl border border-white/40 p-4 shadow-md dark:border-white/10 sm:rounded-[1.75rem] sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Daily goal
              </p>
              <p className="font-display mt-1.5 text-[1.7rem] font-extrabold leading-none text-slate-900 dark:text-white sm:mt-3 sm:text-4xl">
                {todayQuizMinutes}
                <span className="ml-1 text-sm font-bold text-slate-500 dark:text-slate-400 sm:text-lg">
                  / {dailyGoalMinutes} min
                </span>
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d dark:bg-[color:var(--accent-soft)] sm:h-14 sm:w-14 sm:rounded-2xl">
              <Target className="h-5 w-5 sm:h-7 sm:w-7" aria-hidden="true" />
            </span>
          </div>
          <div
            className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10 sm:mt-4 sm:h-3"
            role="progressbar"
            aria-valuenow={dailyGoalPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Daily goal progress: ${dailyGoalPercent}%`}
          >
            <div
              className="progress-theme h-full rounded-full transition-all duration-700"
              style={{ width: `${dailyGoalPercent}%` }}
            />
          </div>
          <p className="mt-2 line-clamp-2 text-xs leading-snug text-slate-500 dark:text-slate-400 sm:mt-3 sm:line-clamp-none sm:text-sm sm:leading-relaxed">
            Quiz minutes logged today against your {dailyGoalMinutes}-minute goal. Total study
            time so far: {stats.totalStudyMinutes.toLocaleString()} minutes.
          </p>
        </article>
      </section>

      {/* ---------------------------------------------- Continue learning */}
      {hasContinueLearning && (
        <section aria-label="Continue learning">
          <h2 className="dash-h2 font-display mb-2.5 type-h2 font-extrabold text-slate-900 dark:text-white sm:mb-4">
            Continue learning
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
            {recentDocuments.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => openDocument(doc.id)}
                aria-label={`Continue studying ${doc.fileName}`}
                className="landing-glass-card card-3d group cursor-pointer rounded-2xl border border-white/40 p-3.5 text-left shadow-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10 sm:rounded-3xl sm:p-5"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d text-white sm:h-11 sm:w-11 sm:rounded-2xl">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-bold text-slate-900 dark:text-white">
                      {doc.fileName}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {doc.subject || 'Document'} · {doc.pageCount} page
                      {doc.pageCount === 1 ? '' : 's'} · updated {relativeTime(doc.updatedAt)}
                    </span>
                  </span>
                  <ArrowRight
                    className="ml-auto h-5 w-5 shrink-0 theme-accent-text transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </span>
              </button>
            ))}
            {recentEnrollments.map((enrollment) => {
              const subject = getSubjectById(enrollment.subjectId);
              const topicCount = subject?.topics.length ?? 0;
              const percent =
                topicCount > 0
                  ? Math.min(
                      100,
                      Math.round((enrollment.completedTopics.length / topicCount) * 100)
                    )
                  : 0;
              return (
                <button
                  key={enrollment.id}
                  type="button"
                  onClick={() => setView('subjects')}
                  aria-label={`Continue ${subject?.name ?? enrollment.subjectId}`}
                  className="landing-glass-card card-3d group cursor-pointer rounded-2xl border border-white/40 p-3.5 text-left shadow-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10 sm:rounded-3xl sm:p-5"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d text-white sm:h-11 sm:w-11 sm:rounded-2xl">
                      <BookOpen className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-slate-900 dark:text-white">
                        {subject?.name ?? enrollment.subjectId}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {enrollment.lastTopic
                          ? `Last topic: ${enrollment.lastTopic}`
                          : `${enrollment.completedTopics.length} topic${enrollment.completedTopics.length === 1 ? '' : 's'} completed`}
                      </span>
                    </span>
                    <ArrowRight
                      className="h-5 w-5 shrink-0 theme-accent-text transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                  {topicCount > 0 && (
                    <span className="mt-2.5 block sm:mt-4">
                      <span className="block h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                        <span
                          className="progress-theme block h-full rounded-full"
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                      <span className="mt-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {enrollment.completedTopics.length} of {topicCount} topics · {percent}%
                      </span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ------------------------------------------------- Quick actions */}
      <section aria-label="Quick actions">
        <h2 className="dash-h2 font-display mb-2.5 type-h2 font-extrabold text-slate-900 dark:text-white sm:mb-4">
          Jump back in
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.view}
                type="button"
                onClick={() => setView(action.view)}
                aria-label={`Go to ${action.label}`}
                className="dash-jump landing-glass-card card-3d group cursor-pointer overflow-hidden rounded-2xl border border-white/40 text-left shadow-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10 sm:rounded-3xl"
              >
                {action.image ? (
                  <span className="relative block h-[4.4rem] overflow-hidden sm:h-24">
                    <img decoding="async"
                      src={action.image}
                      alt={action.imageAlt ?? ''}
                      className="dash-jump-img h-full w-full object-cover transition duration-500 group-hover:scale-110"
                      style={{ filter: `hue-rotate(${action.hue}deg) saturate(1.95) contrast(1.1) brightness(1.04)` }}
                      loading="lazy"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{ background: `linear-gradient(180deg, ${action.c1}14 30%, ${action.c2}59 100%), linear-gradient(120deg, ${action.c1}38, transparent 62%)` }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1.5 left-1.5 flex h-7 w-7 items-center justify-center rounded-lg text-white shadow-lg ring-1 ring-white/60 sm:bottom-2 sm:left-2 sm:h-8 sm:w-8"
                      style={{ backgroundImage: `radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, ${action.c1}, ${action.c2})` }}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </span>
                ) : (
                  <span
                    className="relative flex h-[4.4rem] items-center justify-center overflow-hidden sm:h-24"
                    style={{ backgroundImage: `radial-gradient(16rem 9rem at 88% -30%, ${action.c1}cc, transparent 62%), linear-gradient(125deg, ${action.c1}, ${action.c2})` }}
                  >
                    <span aria-hidden="true" className="absolute -right-5 -top-7 h-20 w-20 rounded-full border-[9px] border-white/20" />
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/25 shadow-lg ring-1 ring-white/50 backdrop-blur-sm sm:h-14 sm:w-14">
                      <Icon className="h-6 w-6 text-white sm:h-7 sm:w-7" aria-hidden="true" />
                    </span>
                  </span>
                )}
                <span className="block p-3 sm:p-4">
                  <span className="font-display block text-sm font-bold leading-tight text-slate-900 dark:text-white sm:text-base">
                    {action.label}
                  </span>
                  <span className="mt-0.5 block text-[0.68rem] font-semibold leading-tight text-slate-500 dark:text-slate-400 sm:text-xs">
                    {action.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ----------------------------------------------------- Stat grid */}
      <section aria-label="Your numbers">
        <h2 className="dash-h2 font-display mb-2.5 type-h2 font-extrabold text-slate-900 dark:text-white sm:mb-4">
          Your numbers
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => setView(card.view)}
                aria-label={`${card.label}: ${card.value}. Open related view`}
                className="landing-glass-card card-3d cursor-pointer rounded-2xl border border-white/40 p-3.5 text-left shadow-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10 sm:rounded-3xl sm:p-5"
              >
                <span className="flex items-center justify-between">
                  <span className="text-[0.62rem] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 sm:text-xs">
                    {card.label}
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg icon-tile-3d dark:bg-[color:var(--accent-soft)] sm:h-9 sm:w-9 sm:rounded-xl">
                    <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                  </span>
                </span>
                <span className="font-display mt-1.5 block text-xl font-extrabold leading-none text-slate-900 dark:text-white sm:mt-3 sm:text-3xl">
                  {card.value}
                </span>
                <span className="mt-1 block text-[0.68rem] font-semibold leading-snug text-slate-500 dark:text-slate-400 sm:text-sm">
                  {card.hint}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* --------------------------------------- Weekly XP + deadlines */}
      <section className="grid grid-cols-1 gap-3 sm:gap-5 lg:grid-cols-2">
        <article
          aria-label="Weekly XP"
          className="landing-glass-card rounded-3xl border border-white/40 p-4 shadow-md dark:border-white/10 sm:rounded-[1.75rem] sm:p-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white sm:text-xl">
                Weekly XP
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                XP from your activity log over the last 7 days.
              </p>
            </div>
            <p className="text-right">
              <span className="font-display block text-2xl font-extrabold theme-accent-text sm:text-3xl">
                {stats.weeklyXp.toLocaleString()}
              </span>
              <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                XP this week
              </span>
            </p>
          </div>
          <div className="mt-4 flex h-28 items-end gap-1.5 sm:mt-6 sm:h-36 sm:gap-3" role="img"
            aria-label={`Daily XP for the last 7 days: ${weekBars.map((day) => `${day.xp} XP`).join(', ')}`}
          >
            {weekBars.map((day) => (
              <div key={day.key} className="flex flex-1 flex-col items-center gap-2">
                <span
                  className={`text-xs font-extrabold ${
                    day.xp > 0
                      ? 'theme-accent-text'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {day.xp > 0 ? day.xp : ''}
                </span>
                <div className="flex h-[4.25rem] w-full items-end rounded-lg bg-slate-200/60 dark:bg-white/5 sm:h-24 sm:rounded-xl">
                  <div
                    className={`w-full rounded-xl transition-all duration-700 ${
                      day.isToday
                        ? 'icon-tile-3d'
                        : 'icon-tile-3d'
                    }`}
                    style={{
                      height: day.xp > 0 ? `${Math.max(8, (day.xp / maxDayXp) * 100)}%` : '4%',
                      opacity: day.xp > 0 ? 1 : 0.35,
                    }}
                  />
                </div>
                <span
                  className={`text-xs font-bold ${
                    day.isToday
                      ? 'theme-accent-text'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {day.isToday ? 'Today' : day.label}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            {weekActivityXp > 0
              ? `${weekActivityXp.toLocaleString()} XP logged across the last 7 days — nice momentum.`
              : 'No XP logged in the last 7 days yet. A single quiz will raise the first bar.'}
          </p>
        </article>

        <article
          aria-label="Upcoming deadlines"
          className="landing-glass-card rounded-3xl border border-white/40 p-4 shadow-md dark:border-white/10 sm:rounded-[1.75rem] sm:p-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white sm:text-xl">
                Upcoming deadlines
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Assignments and planner exams, soonest first.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView('planner')}
              className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold theme-accent-text hover:underline"
            >
              Open planner
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {deadlines.length > 0 ? (
            <ul className="mt-3.5 space-y-2 sm:mt-5 sm:space-y-3">
              {deadlines.map((deadline) => (
                <li
                  key={deadline.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white/60 px-3 py-2.5 dark:border-white/10 dark:bg-[#0B1020]/40 sm:gap-4 sm:px-4 sm:py-3"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d dark:bg-[color:var(--accent-soft)]">
                    {deadline.kind === 'exam' ? (
                      <GraduationCap className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <ClipboardList className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900 dark:text-white">
                      {deadline.title}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {deadline.kind === 'exam' ? 'Exam' : 'Assignment'} · {deadline.subject} ·{' '}
                      {formatDueDate(deadline.dateIso)}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                      daysUntil(deadline.dateIso) <= 1
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                        : 'bg-[color:var(--accent-soft)] theme-accent-text dark:bg-[color:var(--accent-soft)]'
                    }`}
                  >
                    {dueLabel(deadline.dateIso)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-5 rounded-3xl border border-dashed border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/50 px-6 py-8 text-center dark:bg-[#0B1020]/40">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl icon-tile-3d text-white">
                <CalendarClock className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="font-display mt-3 font-bold text-slate-900 dark:text-white">
                No upcoming deadlines
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                {overdueCount > 0
                  ? `You have ${overdueCount} overdue assignment${overdueCount === 1 ? '' : 's'} to check. Add exams to your planner to see countdowns here.`
                  : 'Add an exam countdown in your planner, or join a class to receive assignments.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setView('planner')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-2xl btn-theme px-4 py-2.5 text-sm font-bold text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)]"
                >
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  Plan an exam
                </button>
                <button
                  type="button"
                  onClick={() => setView('assignments')}
                  className="btn-3d inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/70 px-4 py-2.5 text-sm font-bold theme-accent-text transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:bg-[color:var(--accent-soft)] dark:text-white"
                >
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  View assignments
                </button>
              </div>
            </div>
          )}
          {deadlines.length > 0 && overdueCount > 0 && (
            <p className="mt-4 text-sm font-semibold text-amber-600 dark:text-amber-300">
              Heads up: {overdueCount} published assignment{overdueCount === 1 ? ' is' : 's are'}{' '}
              past due.
            </p>
          )}
        </article>
      </section>

      {/* --------------------------- More tools (own sections since v9) */}
      <section aria-label="More tools">
        <h2 className="dash-h2 font-display mb-2.5 type-h2 font-extrabold text-slate-900 dark:text-white sm:mb-4">
          More tools
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
          {MORE_TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.view}
                type="button"
                onClick={() => setView(tool.view)}
                aria-label={`Open ${tool.label}`}
                className="landing-glass-card card-3d group cursor-pointer rounded-2xl border border-white/40 p-3.5 text-left shadow-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:border-white/10 sm:rounded-3xl sm:p-4"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-lg ring-1 ring-white/50 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 sm:h-11 sm:w-11 sm:rounded-2xl"
                  style={{
                    backgroundImage: `radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,0.55), transparent 46%), linear-gradient(145deg, ${tool.c1}, ${tool.c2})`,
                  }}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-display mt-2.5 flex items-center gap-1 text-sm font-bold leading-tight text-slate-900 dark:text-white">
                  <span className="min-w-0">{tool.label}</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 shrink-0 theme-accent-text transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-0.5 block text-[0.68rem] font-semibold leading-tight text-slate-500 dark:text-slate-400 sm:text-xs">
                  {tool.description}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ------------------------------------------------ Recent activity */}
      <section
        aria-label="Recent activity"
        className="landing-glass-card rounded-3xl border border-white/40 p-4 shadow-md dark:border-white/10 sm:rounded-[1.75rem] sm:p-6 lg:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display type-h2 font-extrabold text-slate-900 dark:text-white">
              Recent activity
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Your latest study moments, newest first.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('analytics')}
            className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold theme-accent-text hover:underline"
          >
            View analytics
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {recentActivities.length > 0 ? (
          <ul className="mt-5 divide-y divide-slate-200/70 dark:divide-white/10">
            {recentActivities.map((activity) => (
              <li key={activity.id} className="flex items-center gap-3 py-2.5 sm:gap-4 sm:py-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl icon-tile-3d dark:bg-[color:var(--accent-soft)]">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-900 dark:text-white">
                    {activity.title}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {ACTIVITY_LABELS[activity.kind]} · {relativeTime(activity.createdAt)}
                  </span>
                </span>
                {activity.xpDelta !== 0 && (
                  <span className="theme-chip shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold">
                    {activity.xpDelta > 0 ? '+' : ''}
                    {activity.xpDelta} XP
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-5 rounded-3xl border border-dashed border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/50 px-6 py-10 text-center dark:bg-[#0B1020]/40">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl icon-tile-3d text-white">
              <Sparkles className="h-7 w-7" aria-hidden="true" />
            </span>
            <h3 className="font-display mt-4 type-h3 font-bold text-slate-900 dark:text-white">
              No activity yet
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
              Upload a document, study a video, or take a quiz — your sessions and XP will appear
              here.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setView('documents')}
                className="inline-flex cursor-pointer items-center gap-2 rounded-2xl btn-theme px-5 py-3 text-sm font-bold text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)]"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                Upload a PDF
              </button>
              <button
                type="button"
                onClick={() => setView('quizzes')}
                className="btn-3d inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-white/70 px-5 py-3 text-sm font-bold theme-accent-text transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] dark:bg-[color:var(--accent-soft)] dark:text-white"
              >
                <Target className="h-4 w-4" aria-hidden="true" />
                Take a quiz
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
