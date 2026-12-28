import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  FileText,
  Home,
  Layers,
  Menu,
  Settings,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppView } from '../types';

const DESKTOP_PRIMARY_NAV: Array<{ id: AppView; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'documents', label: 'Documents' },
  { id: 'subjects', label: 'Subjects' },
  { id: 'quizzes', label: 'Quizzes' },
  { id: 'dashboard', label: 'Dashboard' },
];

const MORE_ITEMS: Array<{ id: AppView; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'flashcards', label: 'Flashcards', desc: 'Interactive flip decks & spaced recall', icon: Layers },
  { id: 'daily', label: 'Daily Challenge', desc: 'Fresh multi-subject quiz every day', icon: CalendarCheck },
  { id: 'leaderboard', label: 'Leaderboard', desc: 'Rankings by XP, accuracy & streak', icon: Trophy },
  { id: 'profile', label: 'Profile & Settings', desc: 'Theme, language, PWA install & privacy', icon: Settings },
];

export const Navigation: React.FC = () => {
  const { view, setView, user, profile, openAuthModal, stats } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);

  const navigate = (id: AppView) => {
    setView(id);
    setMoreOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Desktop & Mobile Top Bar — strictly 3-zone contract */}
      <header className="no-print sticky top-0 z-30 h-[52px] md:h-16 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#22141B]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
          >
            AI StudyMate
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {DESKTOP_PRIMARY_NAV.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`relative text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 ${
                    active
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => navigate('profile')}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate">{profile?.displayName || user.displayName || 'Profile'}</span>
                <span className="text-slate-400 dark:text-slate-500">·</span>
                <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">Lv.{stats.level}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="min-h-[38px] md:min-h-[40px] rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Tab Bar (60px height; combined with 52px top = 112px = 13.2% of 844px) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#22141B]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-full items-center">
          {[
            { id: 'home' as AppView, label: 'Home', icon: Home },
            { id: 'documents' as AppView, label: 'Docs', icon: FileText },
            { id: 'subjects' as AppView, label: 'Subjects', icon: BookOpen },
            { id: 'quizzes' as AppView, label: 'Quizzes', icon: Zap },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[10px] font-medium mt-0.5">{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              ['flashcards', 'daily', 'leaderboard', 'profile', 'dashboard'].includes(view)
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-medium mt-0.5">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="More learning sections"
          className="md:hidden fixed inset-0 z-50 flex items-end bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                More sections
              </h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="w-full min-h-[56px] flex items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Dashboard</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Charts, streaks &amp; achievements</p>
                </div>
              </button>
              {MORE_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className="w-full min-h-[56px] flex items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Icon className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
