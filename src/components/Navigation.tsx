import React from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  FileText,
  GraduationCap,
  Home,
  Layers,
  Menu,
  MessageSquareText,
  Moon,
  NotebookPen,
  PlaySquare,
  Settings,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppView } from '../types';

interface NavEntry {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: 'assignments' | 'evaluation' | 'notifications';
}

const NAV_GROUPS: Array<{ title: string; items: NavEntry[] }> = [
  {
    title: 'Learning',
    items: [
      { id: 'home', label: 'Welcome Showcase', icon: Home },
      { id: 'learning', label: 'My Learning', icon: BookOpen },
      { id: 'documents', label: 'My Documents', icon: FileText },
      { id: 'youtube', label: 'YouTube Learning', icon: PlaySquare },
      { id: 'notes', label: 'Notes & Materials', icon: NotebookPen },
      { id: 'tutor', label: 'AI Tutor', icon: MessageSquareText },
    ],
  },
  {
    title: 'Assessment',
    items: [
      { id: 'assignments', label: 'Assignments', icon: ClipboardCheck, badgeKey: 'assignments' },
      { id: 'evaluation', label: 'Answer Evaluation', icon: FileCheck2, badgeKey: 'evaluation' },
      { id: 'quizzes', label: 'Quizzes & Mock Tests', icon: Zap },
      { id: 'flashcards', label: 'Flashcards', icon: Layers },
    ],
  },
  {
    title: 'Insights',
    items: [
      { id: 'planner', label: 'Study Planner', icon: CalendarDays },
      { id: 'analytics', label: 'Performance Analytics', icon: BarChart3 },
      { id: 'achievements', label: 'Achievements', icon: Award },
    ],
  },
  {
    title: 'Workspace',
    items: [
      { id: 'teacher', label: 'Teacher Portal', icon: GraduationCap },
      { id: 'profile', label: 'Profile & Settings', icon: Settings },
    ],
  },
];

const VIEW_LABELS: Record<AppView, string> = {
  landing: 'AI StudyMate',
  home: 'Welcome Showcase',
  dashboard: 'Dashboard',
  learning: 'My Learning',
  documents: 'My Documents',
  subjects: 'My Learning',
  youtube: 'YouTube Learning',
  notes: 'Notes & Materials',
  tutor: 'AI Tutor',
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
    role,
    theme,
    toggleTheme,
    openAuthModal,
    stats,
    assignments,
    submissions,
    evaluations,
  } = useApp();

  const uid = user?.uid || 'guest';

  // Real dynamic badge counts
  const availableAssignmentsCount = assignments.filter((a) => {
    if (a.status !== 'published') return false;
    const hasSub = submissions.some((s) => s.assignmentId === a.id && s.studentId === uid && s.status !== 'in_progress');
    return !hasSub && Date.parse(a.dueDate) > Date.now();
  }).length;

  const pendingReviewCount =
    role === 'teacher'
      ? submissions.filter(
          (s) =>
            (s.status === 'submitted' || s.status === 'under_review') &&
            !evaluations.some((e) => e.submissionId === s.id && e.status === 'approved_released')
        ).length
      : evaluations.filter((e) => e.studentId === uid && e.status === 'approved_released').length;

  const getBadge = (key?: NavEntry['badgeKey']): number => {
    if (key === 'assignments') return availableAssignmentsCount;
    if (key === 'evaluation') return pendingReviewCount;
    if (key === 'notifications') return unreadNotificationsCount;
    return 0;
  };

  const isActiveView = (id: AppView): boolean => {
    if (id === 'learning' && view === 'subjects') return true;
    if (id === 'achievements' && (view === 'daily' || view === 'leaderboard')) return true;
    return view === id;
  };

  const renderNavContent = (isMobileDrawer: boolean) => {
    const collapsed = !isMobileDrawer && sidebarCollapsed;
    return (
      <div className="flex h-full flex-col">
        {/* Brand Header */}
        <div
          className={`flex h-16 items-center border-b border-[#B8E3F5]/60 dark:border-slate-800/80 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => setView('dashboard')}
            title="AI StudyMate Dashboard"
            className="flex items-center gap-2.5 min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-[#75CFF0] via-[#36B9E8] to-[#0D78AD] flex items-center justify-center text-white border border-white/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_16px_-4px_rgba(13,120,173,0.5)]">
              <GraduationCap className="w-5 h-5" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="text-left min-w-0">
                <p className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  AI StudyMate
                </p>
                <p className="text-[10px] font-medium text-blue-600 dark:text-[#87CEEB] uppercase tracking-wider truncate">
                  {role === 'teacher' ? 'Teacher Workspace' : 'Student Hub'}
                </p>
              </div>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-[#DDF3FF]/70 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          ) : (
            !collapsed && (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-[#DDF3FF]/70 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )
          )}
        </div>

        {/* Scrollable 15 Navigation Sections */}
        <nav
          aria-label={isMobileDrawer ? 'Mobile sidebar navigation' : 'Sidebar navigation'}
          className="flex-1 overflow-y-auto px-2.5 py-2 space-y-2.5"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-0.5">
              {!collapsed && (
                <p className="px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.title}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActiveView(item.id);
                const badge = getBadge(item.badgeKey);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={`group relative w-full flex items-center rounded-xl transition-all duration-150 ${
                      collapsed
                        ? 'justify-center px-2 py-2'
                        : isMobileDrawer
                        ? 'gap-3 px-3 py-2.5 text-left'
                        : 'gap-3 px-3 py-2 text-left'
                    } ${
                      active
                        ? 'bg-gradient-to-r from-[#75CFF0]/40 to-[#DFF5FF]/70 dark:from-[#36B9E8]/24 dark:to-[#0D78AD]/28 text-[#123B56] dark:text-white font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[inset_0_1px_0_rgba(223,245,255,0.14)]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-[#DFF5FF]/55 dark:hover:bg-slate-800/70 hover:text-[#123B56] dark:hover:text-white font-medium'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[#0D78AD] dark:bg-[#75CFF0]"
                      />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        active
                          ? 'text-[#1875AD] dark:text-[#87CEEB]'
                          : 'text-slate-500 dark:text-slate-400 group-hover:text-[#1875AD] dark:group-hover:text-[#87CEEB]'
                      }`}
                    />
                    {!collapsed && (
                      <span className="flex-1 text-[13px] truncate">{item.label}</span>
                    )}
                    {badge > 0 && (
                      <span
                        className={`${
                          collapsed
                            ? 'absolute top-1 right-1 min-w-[16px] h-4 px-1 text-[9px]'
                            : 'min-w-[20px] h-5 px-1.5 text-[10px]'
                        } inline-flex items-center justify-center rounded-full bg-[#E63946] text-white font-bold font-mono tabular-nums`}
                      >
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Utility / Collapse Control */}
        {(collapsed && !isMobileDrawer) || !collapsed ? (
          <div className="border-t border-[#B8E3F5]/60 dark:border-slate-800/80 p-2.5 space-y-1.5">
            {!isMobileDrawer && collapsed && (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="w-full flex items-center justify-center py-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-[#DDF3FF]/50 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {!collapsed && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#DDF3FF]/45 dark:bg-slate-800/50 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="font-semibold">Lv.{stats.level}</span>
                <span className="font-mono tabular-nums text-[#1875AD] dark:text-[#87CEEB]">
                  {stats.totalXp.toLocaleString()} XP
                </span>
              </div>
            )}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <>
      {/* Fixed Desktop Collapsible Glassmorphism Sidebar */}
      <aside
        className={`no-print hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col border-r border-white/85 dark:border-[#75CFF0]/20 bg-white/68 dark:bg-[#082032]/80 backdrop-blur-2xl shadow-[6px_0_32px_-12px_rgba(18,59,86,0.14)] transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[256px]'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileNavOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="no-print lg:hidden fixed inset-0 z-50 flex bg-slate-950/55 backdrop-blur-sm"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-[272px] max-w-[85vw] h-full border-r border-white/60 dark:border-slate-800 bg-white/95 dark:bg-[#0B1B2E]/95 backdrop-blur-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Top Glass Header Utility Bar (aligned to main workspace area) */}
      <header
        className={`no-print sticky top-0 z-30 h-14 border-b border-[#B8E3F5]/60 dark:border-slate-800/80 bg-white/72 dark:bg-[#0B1B2E]/78 backdrop-blur-xl transition-[padding] duration-200 ${
          sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[256px]'
        }`}
      >
        <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6 max-w-7xl mx-auto">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-xl border border-[#B8E3F5] dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-slate-100 shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <span className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {VIEW_LABELS[view] || 'AI StudyMate'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-[#B8E3F5]/80 dark:border-slate-700 bg-white/75 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:bg-[#DDF3FF]/70 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={`Notifications (${unreadNotificationsCount} unread)`}
              className="relative w-9 h-9 inline-flex items-center justify-center rounded-xl border border-[#B8E3F5]/80 dark:border-slate-700 bg-white/75 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:bg-[#DDF3FF]/70 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 inline-flex items-center justify-center rounded-full bg-[#E63946] text-white text-[9px] font-bold font-mono tabular-nums">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setView('profile')}
                className="min-h-[36px] inline-flex items-center gap-2 rounded-xl border border-[#B8E3F5] dark:border-slate-700 bg-white/80 dark:bg-slate-900/75 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-[#DDF3FF]/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <span className="max-w-[96px] sm:max-w-[120px] truncate">
                  {profile?.displayName || user.displayName || 'Profile'}
                </span>
                <span className="hidden sm:inline text-slate-400">·</span>
                <span className="hidden sm:inline font-mono tabular-nums text-[#1875AD] dark:text-[#87CEEB]">
                  Lv.{stats.level}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="min-h-[36px] rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>
    </>
  );
};
