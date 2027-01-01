import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Camera,
  ChevronsLeft,
  ChevronsRight,
  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  Crown,
  FerrisWheel,
  Flame,
  FolderOpen,
  Globe,
  IdCard,
  Layers,
  LayoutDashboard,
  Library,
  LogIn,
  LogOut,
  Menu,
  MoreVertical,
  PanelLeftClose,
  Moon,
  NotebookPen,
  Presentation,
  Sun,
  Target,
  Timer,
  Trophy,
  UserRound,
  X,
  Youtube,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PROFILE_PHOTO_EVENT,
  PROFILE_PHOTO_KEY,
  getStoredProfilePhoto,
} from '../utils/profilePhoto';
import type { AppView } from '../types';
import { roleLabel } from '../utils/userRole';
import { AvatarArt } from './AvatarArt';
import {
  AVATAR_EVENT,
  avatarStorageKey,
  findAvatarOption,
  getStoredAvatar,
  type AvatarOption,
} from '../utils/avatars';
import { Logo as AppLogo } from './Logo';

/**
 * Layout contract with App.tsx:
 *  - Expanded sidebar width: w-72  (18rem)  -> App pads content with lg:pl-72
 *  - Collapsed icon rail:    w-20  (5rem)   -> App pads content with lg:pl-20
 *  - Below lg the sidebar becomes an overlay drawer (no content padding).
 *  - The top bar is sticky and lives inside App's padded column.
 */

interface NavItem {
  view: AppView;
  label: string;
  icon: LucideIcon;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Learning',
    items: [
      { view: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { view: 'learning', label: 'My Learning', icon: BookOpen },
      { view: 'subjects', label: 'Subjects', icon: Library },
      { view: 'documents', label: 'My Documents', icon: FolderOpen },
      { view: 'youtube', label: 'YouTube Learning', icon: Youtube },
      { view: 'notes', label: 'Notes & Materials', icon: NotebookPen },
      { view: 'tutor', label: 'Black Panther AI', icon: Bot },
    ],
  },
  {
    title: 'Assessment',
    items: [
      { view: 'assignments', label: 'Assignments', icon: ClipboardList },
      { view: 'evaluation', label: 'Answer Evaluation', icon: ClipboardCheck },
      { view: 'quizzes', label: 'Quizzes & Mock Tests', icon: CircleHelp },
      { view: 'flashcards', label: 'Flashcards', icon: Layers },
    ],
  },
  {
    title: 'Insights',
    items: [
      { view: 'planner', label: 'Study Planner', icon: CalendarDays },
      { view: 'analytics', label: 'Performance Analytics', icon: BarChart3 },
      { view: 'achievements', label: 'Achievements', icon: Trophy },
      { view: 'daily', label: 'Daily Challenge', icon: Target },
      { view: 'leaderboard', label: 'Leaderboard', icon: Crown },
    ],
  },
  {
    title: 'More Tools',
    items: [
      { view: 'photo-doubt', label: 'Photo Doubt Solver', icon: Camera },
      { view: 'spin-learn', label: 'Spin & Learn', icon: FerrisWheel },
      { view: 'focus-timer', label: 'Focus Timer', icon: Timer },
      { view: 'exam-countdown', label: 'Exam Countdown', icon: CalendarClock },
      { view: 'progress-card', label: 'Progress Card', icon: IdCard },
      { view: 'timetable', label: 'Study Timetable', icon: CalendarRange },
    ],
  },
  {
    title: 'Workspace',
    items: [
      { view: 'teacher', label: 'Teacher Portal', icon: Presentation },
      { view: 'profile', label: 'Profile & Settings', icon: UserRound },
    ],
  },
];

const VIEW_TITLES: Record<AppView, string> = {
  landing: 'AI StudyMate',
  dashboard: 'Dashboard',
  learning: 'My Learning',
  documents: 'My Documents',
  subjects: 'Subjects',
  youtube: 'YouTube Learning',
  notes: 'Notes & Materials',
  tutor: 'Black Panther AI',
  assignments: 'Assignments',
  evaluation: 'Answer Evaluation',
  quizzes: 'Quizzes & Mock Tests',
  flashcards: 'Flashcards',
  planner: 'Study Planner',
  analytics: 'Performance Analytics',
  teacher: 'Teacher Portal',
  achievements: 'Achievements',
  daily: 'Daily Challenge',
  leaderboard: 'Leaderboard',
  profile: 'Profile & Settings',
  'photo-doubt': 'Photo Doubt Solver',
  'spin-learn': 'Spin & Learn',
  'focus-timer': 'Focus Timer',
  'exam-countdown': 'Exam Countdown',
  'progress-card': 'Progress Card',
  timetable: 'Study Timetable',
};

const VIEW_SUBTITLES: Partial<Record<AppView, string>> = {
  dashboard: 'Your study day at a glance',
  learning: 'Pick up right where you left off',
  documents: 'Summaries, Q&A and flashcards from your PDFs',
  subjects: 'Browse subjects and start a new topic',
  youtube: 'Turn videos into notes, quizzes and flashcards',
  notes: 'Your saved notes and study materials',
  tutor: 'Ask anything, learn step by step',
  assignments: 'Classwork, submissions and deadlines',
  evaluation: 'Get feedback on your written answers',
  quizzes: 'Test yourself and earn XP',
  flashcards: 'Revise smarter with spaced repetition',
  planner: 'Plan your week and hit your goals',
  analytics: 'Track progress, accuracy and streaks',
  teacher: 'Classes, assignments and answer keys',
  achievements: 'Badges you have earned so far',
  daily: 'One fresh challenge every day',
  leaderboard: 'See how you rank this week',
  profile: 'Account, preferences and settings',
  'photo-doubt': 'Snap a question, get a step-by-step solution',
  'spin-learn': 'Spin the daily wheel and win study rewards',
  'focus-timer': 'Pomodoro sprints with timed breaks',
  'exam-countdown': 'Days left and your revision plan',
  'progress-card': 'Your shareable level, XP and streak card',
  timetable: 'AI day-wise plan until your exam',
};

const iconButtonClass =
  'relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/80 dark:border-[#A5B4FC]/25 bg-white/70 dark:bg-[#1E2642]/70 text-[#0F172A] dark:text-[#E8ECF8] shadow-[0_8px_20px_-10px_rgba(15,23,42,0.35)] backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-[#A5B4FC] hover:text-[#2563EB] dark:hover:text-[#A5B4FC] hover:shadow-[0_14px_28px_-12px_rgba(37,99,235,0.55)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer';

const Logo: React.FC<{ collapsed: boolean; onNavigate: () => void }> = ({ collapsed, onNavigate }) => (
  <button
    type="button"
    onClick={onNavigate}
    aria-label="AI StudyMate — go to Dashboard"
    title={collapsed ? 'AI StudyMate' : undefined}
    className={`group flex items-center gap-3 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer ${
      collapsed ? 'justify-center' : ''
    }`}
  >
    <span className="perspective-1000 shrink-0">
      <AppLogo
        size={46}
        className="preserve-3d logo-glow transition-transform duration-500 group-hover:[transform:rotateY(-18deg)_rotateX(10deg)_scale(1.06)]"
      />
    </span>
    {!collapsed && (
      <span className="min-w-0 leading-tight">
        <span className="font-display block truncate text-lg font-bold tracking-tight text-[#0F172A] dark:text-white">
          AI <span className="theme-heading">StudyMate</span>
        </span>
        <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
          Study smarter
        </span>
      </span>
    )}
  </button>
);

interface SidebarContentProps {
  collapsed: boolean;
  onNavigate?: () => void;
  showCollapseToggle: boolean;
}

const SidebarContent: React.FC<SidebarContentProps> = ({ collapsed, onNavigate, showCollapseToggle }) => {
  const { view, setView, toggleSidebarCollapsed, stats, role } = useApp();

  const go = (target: AppView) => {
    setView(target);
    onNavigate?.();
  };

  const progress = Math.min(100, Math.max(0, stats.levelProgress));

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Logo */}
      <div className={`flex items-center px-4 pb-4 pt-5 ${collapsed ? 'justify-center px-2' : 'justify-between'}`}>
        <Logo collapsed={collapsed} onNavigate={() => go('dashboard')} />
      </div>

      {/* Nav groups */}
      <nav aria-label="Primary" className="drawer-scroll min-h-0 flex-1 px-3 pb-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="mb-5 last:mb-1">
            {collapsed ? (
              <div aria-hidden="true" className="mx-auto mb-2 h-px w-8 bg-gradient-to-r from-transparent via-[#A5B4FC]/60 to-transparent" />
            ) : (
              <h2 className="px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                {group.title}
              </h2>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = view === item.view;
                return (
                  <li key={item.view}>
                    <button
                      type="button"
                      onClick={() => go(item.view)}
                      aria-current={active ? 'page' : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`group relative flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer ${
                        collapsed ? 'justify-center px-0' : ''
                      } ${
                        active
                          ? 'nav-item-active ring-1'
                          : 'text-slate-600 dark:text-slate-300 hover:translate-x-1 hover:bg-white/70 dark:hover:bg-white/[0.06] hover:text-[#0F172A] dark:hover:text-white hover:shadow-[0_12px_24px_-16px_rgba(15,23,42,0.45)]'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-300 group-hover:-rotate-6 group-hover:scale-110 ${
                          active
                            ? 'bg-white/20 text-white ring-1 ring-white/40'
                            : 'theme-chip'
                        }`}
                      >
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                      {!collapsed && <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>}
                      {!collapsed && item.view === 'teacher' && role === 'teacher' && (
                        <span className="shrink-0 rounded-full bg-[#A5B4FC]/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2563EB] dark:text-[#A5B4FC]">
                          You
                        </span>
                      )}
                      {active && !collapsed && (
                        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.95)]" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Level / XP / streak */}
      <div className={`px-3 pb-3 ${collapsed ? 'px-2' : ''}`}>
        {collapsed ? (
          <div
            title={`Level ${stats.level} · ${stats.levelTitle} · ${stats.totalXp} XP · ${stats.streak}-day streak`}
            className="liquid-glass flex flex-col items-center gap-1.5 rounded-2xl bg-white/60 dark:bg-[#1E2642]/60 px-1 py-3 text-center ring-1 ring-white/70 dark:ring-[#A5B4FC]/20"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#A5B4FC] to-[#2563EB] font-display text-xs font-black text-white shadow-[0_10px_20px_-8px_rgba(37,99,235,0.9)]">
              {stats.level}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-orange-500 dark:text-orange-300">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {stats.streak}
            </span>
          </div>
        ) : (
          <div className="liquid-glass card-3d rounded-3xl bg-white/60 dark:bg-[#1E2642]/60 p-4 ring-1 ring-white/70 dark:ring-[#A5B4FC]/20">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A5B4FC] via-[#2563EB] to-[#0F172A] font-display text-sm font-black text-white shadow-[0_12px_24px_-10px_rgba(37,99,235,0.9)] ring-1 ring-white/50">
                Lv{stats.level}
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-bold text-[#0F172A] dark:text-white">{stats.levelTitle}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {stats.totalXp.toLocaleString()} XP
                  {stats.xpToNext > 0 ? ` · ${stats.xpToNext.toLocaleString()} to Lv${stats.level + 1}` : ' · max level'}
                </p>
              </div>
              <span
                title={`${stats.streak}-day study streak`}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-100/80 dark:bg-orange-400/15 px-2.5 py-1 text-xs font-bold text-orange-600 dark:text-orange-300 ring-1 ring-orange-200/70 dark:ring-orange-300/20"
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                {stats.streak}
              </span>
            </div>
            <div
              className="mt-3 h-2 overflow-hidden rounded-full bg-[#EEF2FF] dark:bg-[#0B1020]/70 ring-1 ring-white/60 dark:ring-[#A5B4FC]/15"
              role="progressbar"
              aria-label={`Level ${stats.level} progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div
                className="progress-theme h-full rounded-full bg-gradient-to-r from-[#A5B4FC] to-[#2563EB] shadow-[0_0_12px_rgba(165,180,252,0.8)] transition-[width] duration-700"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className={`flex items-center gap-2 border-t border-white/60 dark:border-[#A5B4FC]/10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 ${collapsed ? 'flex-col px-2' : ''}`}>
        <button
          type="button"
          onClick={() => go('landing')}
          aria-label="Back to landing page"
          title={collapsed ? 'Back to landing page' : undefined}
          className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/70 dark:hover:bg-white/[0.06] hover:text-[#2563EB] dark:hover:text-[#A5B4FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer ${
            collapsed ? 'justify-center px-2' : 'flex-1'
          }`}
        >
          <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Back to landing</span>}
        </button>
        {showCollapseToggle && (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Minimize sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand sidebar' : 'Minimize sidebar (full screen)'}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 ring-1 ring-slate-200/80 dark:ring-white/10 transition-colors duration-150 hover:bg-white/80 dark:hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer"
          >
            <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
            <span>Minimize</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const Navigation: React.FC = () => {
  const {
    view,
    setView,
    sidebarCollapsed,
    toggleSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    setNotificationsOpen,
    unreadNotificationsCount,
    user,
    profile,
    displayName: effectiveName,
    role,
    theme,
    toggleTheme,
    openAuthModal,
    logout,
    stats,
  } = useApp();

  // Locally stored profile photo (Profile & Settings) wins over the account
  // photo. Refresh on same-tab changes and cross-tab `storage` events.
  const [localPhoto, setLocalPhoto] = useState<string>(() => getStoredProfilePhoto());
  useEffect(() => {
    const refresh = () => setLocalPhoto(getStoredProfilePhoto());
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === PROFILE_PHOTO_KEY) refresh();
    };
    window.addEventListener(PROFILE_PHOTO_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PROFILE_PHOTO_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Close the mobile drawer with Escape.
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen, setMobileNavOpen]);

  // Lock page scroll while the mobile drawer (incl. the bottom-nav "More"
  // sheet, which is this same drawer) is open, so touch drags scroll the
  // drawer's own nav list instead of the content behind it. The previous
  // scroll position and body styles are restored on close/unmount.
  useEffect(() => {
    if (!mobileNavOpen) return;
    const scrollY = window.scrollY;
    const { body, documentElement } = document;
    const prev = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyOverflow: body.style.overflow,
      htmlOverflow: documentElement.style.overflow,
      htmlOverscroll: documentElement.style.overscrollBehavior,
    };
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.overflow = 'hidden';
    documentElement.style.overflow = 'hidden';
    documentElement.style.overscrollBehavior = 'none';
    return () => {
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.left = prev.bodyLeft;
      body.style.right = prev.bodyRight;
      body.style.overflow = prev.bodyOverflow;
      documentElement.style.overflow = prev.htmlOverflow;
      documentElement.style.overscrollBehavior = prev.htmlOverscroll;
      window.scrollTo(0, scrollY);
    };
  }, [mobileNavOpen]);

  // Chosen 3D avatar for the active role (uploaded photo still wins).
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarOption | null>(
    () => getStoredAvatar(role) ?? findAvatarOption(profile?.avatarId, role)
  );
  useEffect(() => {
    const refresh = () =>
      setSelectedAvatar(
        getStoredAvatar(role) ?? findAvatarOption(profile?.avatarId, role)
      );
    refresh();
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === avatarStorageKey(role)) refresh();
    };
    window.addEventListener(AVATAR_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(AVATAR_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [role, profile?.avatarId]);

  const displayName = effectiveName || user?.email?.split('@')[0] || 'Student';
  const photoURL = localPhoto || (!selectedAvatar ? profile?.photoURL || user?.photoURL || '' : '');
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'S';
  const subtitle = VIEW_SUBTITLES[view];

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        aria-label="Sidebar"
        aria-hidden={sidebarCollapsed}
        className={`liquid-glass no-print fixed inset-y-0 left-0 z-40 hidden w-72 border-r border-white/60 dark:border-[#A5B4FC]/15 bg-white/70 dark:bg-[#0B1020]/85 shadow-[24px_0_60px_-40px_rgba(15,23,42,0.55)] backdrop-blur-xl transition-transform duration-200 lg:block ${
          sidebarCollapsed ? '-translate-x-full pointer-events-none' : 'translate-x-0'
        }`}
      >
        <SidebarContent collapsed={false} showCollapseToggle />
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 h-[100dvh] max-h-[100dvh] overscroll-contain lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="absolute inset-0 h-full w-full cursor-pointer bg-[#0B1020]/60 backdrop-blur-sm"
          />
          <aside className="liquid-glass absolute inset-y-0 left-0 flex h-[100dvh] max-h-[100dvh] w-72 max-w-[88vw] flex-col overflow-hidden overscroll-contain border-r border-white/60 dark:border-[#A5B4FC]/15 bg-white/85 dark:bg-[#0B1020]/95 shadow-[32px_0_80px_-32px_rgba(11,16,32,0.8)] backdrop-blur-2xl">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className={`${iconButtonClass} absolute right-3 top-4 z-10`}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-h-0 flex-1">
              <SidebarContent collapsed={false} showCollapseToggle={false} onNavigate={() => setMobileNavOpen(false)} />
            </div>
          </aside>
        </div>
      )}

      {/* Top bar (sticky, inside App's padded column) */}
      <header className="no-print sticky top-0 z-30 border-b border-white/60 dark:border-[#A5B4FC]/10 bg-white/60 dark:bg-[#0B1020]/70 backdrop-blur-2xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileNavOpen}
            className={`${iconButtonClass} lg:hidden`}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label="Open sidebar"
              aria-expanded={false}
              title="Open sidebar"
              className={`${iconButtonClass} hidden lg:inline-flex`}
            >
              <MoreVertical className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          <span aria-hidden="true" className="theme-title-bar hidden h-9 w-1.5 shrink-0 rounded-full min-[420px]:block" />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="theme-heading font-display truncate text-lg font-bold tracking-tight sm:text-xl">
              {VIEW_TITLES[view]}
            </h1>
            {subtitle && (
              <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">{subtitle}</p>
            )}
          </div>

          <span
            title={`${stats.streak}-day study streak`}
            className="hidden shrink-0 items-center gap-1.5 rounded-full bg-orange-100/80 dark:bg-orange-400/15 px-3 py-1.5 text-xs font-bold text-orange-600 dark:text-orange-300 ring-1 ring-orange-200/70 dark:ring-orange-300/20 md:inline-flex"
          >
            <Flame className="h-4 w-4" aria-hidden="true" />
            {stats.streak} day{stats.streak === 1 ? '' : 's'}
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className={iconButtonClass}
          >
            {theme === 'dark' ? (
              <Sun className="h-5 w-5 transition-transform duration-500 hover:rotate-45" aria-hidden="true" />
            ) : (
              <Moon className="h-5 w-5 transition-transform duration-500 hover:-rotate-12" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            aria-label={
              unreadNotificationsCount > 0
                ? `Open notifications, ${unreadNotificationsCount} unread`
                : 'Open notifications'
            }
            title="Notifications"
            className={iconButtonClass}
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-rose-600 px-1 text-[10px] font-black text-white shadow-[0_6px_14px_-4px_rgba(225,29,72,0.9)] ring-2 ring-white dark:ring-[#0B1020]">
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          {user ? (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setView('profile')}
                aria-label={`Open profile for ${displayName}`}
                title="Profile & Settings"
                className="group flex items-center gap-2.5 rounded-2xl border border-white/80 dark:border-[#A5B4FC]/25 bg-white/70 dark:bg-[#1E2642]/70 py-1.5 pl-1.5 pr-3 shadow-[0_8px_20px_-10px_rgba(15,23,42,0.35)] backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-[#A5B4FC] hover:shadow-[0_14px_28px_-12px_rgba(37,99,235,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer"
              >
                {photoURL ? (
                  <img decoding="async"
                    src={photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (photoURL === localPhoto) setLocalPhoto('');
                    }}
                    className="h-8 w-8 rounded-xl object-cover ring-1 ring-white/70 dark:ring-[#A5B4FC]/30 transition-transform duration-300 group-hover:scale-105"
                  />
                ) : selectedAvatar ? (
                  <AvatarArt
                    option={selectedAvatar}
                    className="h-8 w-8 rounded-xl ring-1 ring-white/70 dark:ring-[#A5B4FC]/30 transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#A5B4FC] to-[#2563EB] text-xs font-black text-white ring-1 ring-white/50 transition-transform duration-300 group-hover:scale-105">
                    {initials}
                  </span>
                )}
                <span className="hidden max-w-[140px] truncate text-sm font-semibold text-[#0F172A] dark:text-white sm:block">
                  {displayName}
                </span>
                <span
                  aria-label={`Workspace role: ${roleLabel(role)}`}
                  className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 md:inline-flex ${
                    role === 'teacher'
                      ? 'bg-violet-100 text-violet-800 ring-violet-300 dark:bg-violet-400/15 dark:text-violet-200 dark:ring-violet-400/40'
                      : 'bg-blue-100 text-blue-800 ring-blue-300 dark:bg-blue-400/15 dark:text-blue-200 dark:ring-blue-400/40'
                  }`}
                >
                  {roleLabel(role)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void logout();
                }}
                aria-label="Log out"
                title="Log out"
                className={iconButtonClass}
              >
                <LogOut className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
            {(localPhoto || selectedAvatar) && (
              <button
                type="button"
                onClick={() => setView('profile')}
                aria-label="Open profile"
                title="Profile & Settings"
                className="shrink-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer"
              >
                {localPhoto ? (
                  <img decoding="async"
                    src={localPhoto}
                    alt=""
                    onError={() => setLocalPhoto('')}
                    className="h-10 w-10 rounded-2xl object-cover ring-1 ring-white/70 dark:ring-[#A5B4FC]/30"
                  />
                ) : selectedAvatar ? (
                  <AvatarArt
                    option={selectedAvatar}
                    className="h-10 w-10 rounded-2xl ring-1 ring-white/70 dark:ring-[#A5B4FC]/30"
                  />
                ) : null}
              </button>
            )}
            <span
              aria-label={`Workspace role: ${roleLabel(role)}`}
              title="Workspace role — change it in Profile & Settings"
              className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 md:inline-flex ${
                role === 'teacher'
                  ? 'bg-violet-100 text-violet-800 ring-violet-300 dark:bg-violet-400/15 dark:text-violet-200 dark:ring-violet-400/40'
                  : 'bg-blue-100 text-blue-800 ring-blue-300 dark:bg-blue-400/15 dark:text-blue-200 dark:ring-blue-400/40'
              }`}
            >
              {roleLabel(role)}
            </span>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="btn-theme inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-2xl px-3.5 sm:px-4 py-2.5 text-sm font-bold text-white shadow-[0_16px_32px_-14px_rgba(37,99,235,0.9)] ring-1 ring-[#A5B4FC]/50 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-14px_rgba(37,99,235,1)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign In
            </button>
            </>
          )}
        </div>
      </header>

      {/* Mobile bottom navigation: Dashboard, Documents, YouTube, Quiz, More */}
      <nav aria-label="Mobile" className="no-print bottom-nav-safe fixed inset-x-0 bottom-0 z-40 lg:hidden">
        <div className="liquid-glass mx-3 mb-2 grid grid-cols-5 gap-1 rounded-3xl bg-white/85 p-1.5 shadow-[0_24px_48px_-20px_rgba(15,23,42,0.55)] ring-1 ring-white/70 backdrop-blur-2xl dark:bg-[#111830]/92 dark:ring-[#A5B4FC]/20">
          {[
            { view: 'documents' as AppView, label: 'Documents', icon: FolderOpen },
            { view: 'dashboard' as AppView, label: 'Dashboard', icon: LayoutDashboard },
            { view: 'youtube' as AppView, label: 'YouTube', icon: Youtube },
            { view: 'quizzes' as AppView, label: 'Quiz', icon: CircleHelp },
          ].map((item) => {
            const Icon = item.icon;
            const active = view === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => setView(item.view)}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-bold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer ${
                  active
                    ? 'nav-item-active ring-1'
                    : 'text-slate-500 hover:bg-white/70 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-expanded={mobileNavOpen}
            aria-label="More sections — open navigation menu"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-bold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC] cursor-pointer ${
              !['dashboard', 'documents', 'youtube', 'quizzes'].includes(view)
                ? 'nav-item-active ring-1'
                : 'text-slate-500 hover:bg-white/70 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white'
            }`}
          >
            <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
};
