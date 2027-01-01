import React from 'react';
import {
  CalendarClock,
  CalendarRange,
  Camera,
  FerrisWheel,
  IdCard,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppView } from '../types';
import { SectionScene } from './SectionScene';
import PhotoDoubtSolver from './PhotoDoubtSolver';
import SpinAndLearn from './SpinAndLearn';
import FocusTimer from './FocusTimer';
import ExamCountdown from './ExamCountdown';
import ProgressShareCard from './ProgressShareCard';
import { StudyTimetable } from './StudyTimetable';

/**
 * ToolViews (v9) — the feature widgets that used to be embedded on the
 * Dashboard now live in their own side-menu sections under "More Tools".
 * Each wrapper is just the standard section banner (theme gradient +
 * SectionScene) with the existing widget inside, width-capped so the
 * card widgets that were designed for a half-width dashboard column
 * stay readable on desktop and fit small phones.
 */

type ToolView = Extract<
  AppView,
  'photo-doubt' | 'spin-learn' | 'focus-timer' | 'exam-countdown' | 'progress-card' | 'timetable'
>;

interface ToolShellProps {
  view: ToolView;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  /** Tailwind max-width for the widget column below the banner. */
  contentClassName?: string;
  children: React.ReactNode;
}

const ToolShell: React.FC<ToolShellProps> = ({
  view,
  title,
  subtitle,
  icon: Icon,
  contentClassName = 'max-w-3xl',
  children,
}) => (
  <div className="mx-auto w-full min-w-0 max-w-7xl space-y-4 sm:space-y-6">
    <header className="section-banner card-3d relative overflow-hidden rounded-3xl p-5 sm:p-6">
      <SectionScene view={view} />
      <p className="type-eyebrow flex items-center gap-1.5 text-white/85">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/20 ring-1 ring-white/35 backdrop-blur">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        More Tools
      </p>
      <h1 className="type-h1 font-display mt-2 font-extrabold text-white">{title}</h1>
      <p className="mt-1 type-body max-w-xl text-white/85">{subtitle}</p>
    </header>
    <div className={`mx-auto w-full min-w-0 ${contentClassName}`}>{children}</div>
  </div>
);

export const PhotoDoubtView: React.FC = () => (
  <ToolShell
    view="photo-doubt"
    title="Photo Doubt Solver"
    subtitle="Snap or upload a question photo and get a clear, step-by-step solution."
    icon={Camera}
  >
    <PhotoDoubtSolver />
  </ToolShell>
);

export const SpinLearnView: React.FC = () => (
  <ToolShell
    view="spin-learn"
    title="Spin & Learn"
    subtitle="Spin the daily wheel, answer the challenge and win study rewards."
    icon={FerrisWheel}
  >
    <SpinAndLearn />
  </ToolShell>
);

export const FocusTimerView: React.FC = () => (
  <ToolShell
    view="focus-timer"
    title="Focus Timer"
    subtitle="Pomodoro focus sprints with timed breaks — your sessions are logged as you go."
    icon={Timer}
    contentClassName="max-w-xl"
  >
    <FocusTimer />
  </ToolShell>
);

export const ExamCountdownView: React.FC = () => (
  <ToolShell
    view="exam-countdown"
    title="Exam Countdown"
    subtitle="Days left for every exam, with a revision plan that counts down with you."
    icon={CalendarClock}
    contentClassName="max-w-5xl"
  >
    <ExamCountdown />
  </ToolShell>
);

export const ProgressCardView: React.FC = () => {
  const { profile, user, stats } = useApp();
  const displayName = profile?.displayName?.trim() || user?.displayName?.trim() || 'Learner';
  return (
    <ToolShell
      view="progress-card"
      title="Progress Card"
      subtitle="Your level, XP, streak and badges on one shareable card — download or share it."
      icon={IdCard}
      contentClassName="max-w-2xl"
    >
      <ProgressShareCard
        name={displayName}
        level={stats.level}
        xp={stats.totalXp}
        streak={stats.streak}
        badges={stats.unlockedBadges}
      />
    </ToolShell>
  );
};

export const TimetableView: React.FC = () => (
  <ToolShell
    view="timetable"
    title="Study Timetable"
    subtitle="Generate an AI day-wise study plan from today until your exam. Also available inside the Study Planner."
    icon={CalendarRange}
    contentClassName="max-w-5xl"
  >
    <StudyTimetable />
  </ToolShell>
);
