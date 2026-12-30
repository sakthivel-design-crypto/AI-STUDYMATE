import React, { useEffect, useState } from 'react';
import { Download, LogOut, Moon, Sun, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { LanguageOption } from '../types';

export const ProfileSettingsView: React.FC = () => {
  const {
    user,
    profile,
    stats,
    theme,
    toggleTheme,
    preferredLanguage,
    setPreferredLanguage,
    openAuthModal,
    logout,
    updateUserSettings,
    deleteAccount,
    notify,
  } = useApp();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [showIOSInfo, setShowIOSInfo] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
  }, [profile?.displayName, user?.displayName]);

  const handleSaveName = async () => {
    if (!displayName.trim()) return;
    await updateUserSettings({ displayName: displayName.trim() });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Profile &amp; Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Manage your learning preferences, theme, privacy, and app installation.
        </p>
      </div>

      {/* Account Summary */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        {user ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {profile?.displayName || user.displayName || 'Student'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                <p className="mt-1 text-xs text-blue-600 dark:text-blue-400 font-mono tabular-nums">
                  Level {stats.level} ({stats.levelTitle}) · {stats.totalXp.toLocaleString()} XP · {stats.unlockedBadges.length} badges
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="self-start sm:self-auto min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
              <label htmlFor="profile-display-name" className="sr-only">
                Display name
              </label>
              <input
                id="profile-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={80}
                placeholder="Display name"
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleSaveName}
                className="min-h-[42px] rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Save Name
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Guest Mode
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Sign in to sync documents, chat history, quizzes, streaks, and badges across devices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="self-start sm:self-auto min-h-[42px] rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        )}
      </section>

      {/* Preferences */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
        {/* Theme */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Appearance</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between light and dark reading surfaces.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-800 dark:text-slate-100"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
        </div>

        {/* Workspace Role */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Workspace Role
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between Student learning view and Teacher assessment portal. Note: on client-side Firebase Starter setup, role preferences are self-selected for workflow convenience.
            </p>
          </div>
          <select
            aria-label="Workspace role"
            value={profile?.role ?? 'student'}
            onChange={(e) => updateUserSettings({ role: e.target.value as 'student' | 'teacher' })}
            className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium text-slate-900 dark:text-slate-100 shrink-0"
          >
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
          </select>
        </div>

        {/* Daily Study Goal */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Daily Study Goal (minutes)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tracks your daily progress bar on the Dashboard.
            </p>
          </div>
          <input
            type="number"
            min={10}
            max={480}
            step={5}
            aria-label="Daily study goal in minutes"
            value={profile?.dailyGoalMinutes ?? 45}
            onChange={(e) =>
              updateUserSettings({ dailyGoalMinutes: Math.max(10, Math.min(480, Number(e.target.value) || 45)) })
            }
            className="w-24 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
          />
        </div>

        {/* Language */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Preferred Summary Language
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Used automatically when summarizing uploaded documents.
            </p>
          </div>
          <label htmlFor="pref-lang" className="sr-only">
            Preferred language
          </label>
          <select
            id="pref-lang"
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value as LanguageOption)}
            className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium text-slate-900 dark:text-slate-100"
          >
            <option value="english">English</option>
            <option value="tamil">தமிழ் (Tamil)</option>
            <option value="simple_english">Simple English</option>
          </select>
        </div>

        {/* Leaderboard privacy */}
        {user && (
          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Show on Leaderboard
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Shares only your display name and study totals. Email is never shown.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Show my profile on the public leaderboard"
              checked={profile?.showOnLeaderboard ?? true}
              onChange={(e) => updateUserSettings({ showOnLeaderboard: e.target.checked })}
              className="w-5 h-5 accent-blue-600"
            />
          </div>
        )}

        {/* Notifications */}
        {user && (
          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daily Challenge Reminders
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Show gentle reminders when your daily knowledge challenge is ready.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Enable daily challenge reminders"
              checked={profile?.notificationsEnabled ?? true}
              onChange={(e) => updateUserSettings({ notificationsEnabled: e.target.checked })}
              className="w-5 h-5 accent-blue-600"
            />
          </div>
        )}

        {/* PWA Install inside Settings */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Install AI StudyMate App
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isInstalled
                ? 'Installed and running in standalone mode.'
                : 'Add AI StudyMate to your phone or desktop home screen with offline caching.'}
            </p>
          </div>
          {!isInstalled && (
            <button
              type="button"
              onClick={async () => {
                if (isInstallable) {
                  await install();
                } else if (isIOS) {
                  setShowIOSInfo((v) => !v);
                } else {
                  notify(
                    'Use your browser menu ("Install App" / "Add to Home Screen") to install AI StudyMate.',
                    'info'
                  );
                }
              }}
              className="self-start sm:self-auto min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {isIOS ? 'iOS Install Steps' : 'Install App'}
            </button>
          )}
        </div>
        {showIOSInfo && (
          <div className="p-5 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <p className="font-semibold">How to install on iPhone / iPad:</p>
            <p>1. Tap the Share button in Safari.</p>
            <p>2. Select &ldquo;Add to Home Screen&rdquo; and tap Add.</p>
          </div>
        )}
      </section>

      {/* Danger Zone */}
      {user && (
        <section className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">
              Delete Account
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Permanently deletes your account profile and removes you from the leaderboard.
            </p>
          </div>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="self-start sm:self-auto min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-red-300 dark:border-red-800 px-4 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Delete Account
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteAccount}
                className="min-h-[38px] rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
              >
                Confirm Delete
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
