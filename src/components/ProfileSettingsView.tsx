import React, { useEffect, useRef, useState } from 'react';
import { SectionScene } from './SectionScene';
import { Camera, Check, Download, ImagePlus, Lock, LogOut, Moon, Sun, Trash2 } from 'lucide-react';
import {
  clearStoredProfilePhoto,
  fileToProfilePhotoDataUrl,
  getStoredProfilePhoto,
  initialsForName,
  setStoredProfilePhoto,
} from '../utils/profilePhoto';
import { useApp } from '../context/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { InstallGuideModal } from './PWAInstallBanner';
import type { LanguageOption } from '../types';
import { roleLabel } from '../utils/userRole';
import { AvatarArt } from './AvatarArt';
import { TeacherGate } from './TeacherGate';
import {
  AVATAR_EVENT,
  avatarOptionsForRole,
  avatarStorageKey,
  clearStoredAvatar,
  findAvatarOption,
  getStoredAvatar,
  setStoredAvatar,
  type AvatarOption,
} from '../utils/avatars';
import {
  canSaveProfileName,
  isProfileNameDirty,
  normalizeProfileName,
  resolveProfileNameDraft,
} from '../utils/profileName';

export const ProfileSettingsView: React.FC = () => {
  const {
    user,
    profile,
    guestProfile,
    displayName: effectiveName,
    dailyGoalMinutes,
    role,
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
    teacherUnlocked,
    lockTeacher,
    setView,
  } = useApp();

  const { isInstalled, isIOS, install } = usePWAInstall();
  const [displayName, setDisplayName] = useState(effectiveName || '');
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Profile photo lives in localStorage only (see utils/profilePhoto.ts):
  // updateUserSettings does not accept photoURL and Firestore truncates it.
  const [profilePhoto, setProfilePhoto] = useState<string>(() => getStoredProfilePhoto());
  const [photoError, setPhotoError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [showTeacherGate, setShowTeacherGate] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarOption | null>(
    () => getStoredAvatar(role) ?? findAvatarOption(profile?.avatarId, role)
  );
  const previousSavedNameRef = useRef(effectiveName || '');
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Name draft: typing NEVER saves. The draft only resyncs from the saved
  // name when there is no unsaved edit, so an external refresh cannot
  // overwrite what the user is typing. Saving happens exclusively in
  // handleSaveName, from the explicit Save Name button click.
  useEffect(() => {
    const nextSaved = effectiveName || '';
    const previousSaved = previousSavedNameRef.current;
    setDisplayName((current) =>
      resolveProfileNameDraft(current, previousSaved, nextSaved)
    );
    previousSavedNameRef.current = nextSaved;
  }, [effectiveName]);

  // Selected avatar follows the active role (student/teacher keep their own)
  // and refreshes on same-tab picks and cross-tab storage changes.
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

  const handlePhotoFile = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    setPhotoBusy(true);
    try {
      const dataUrl = await fileToProfilePhotoDataUrl(file);
      if (!setStoredProfilePhoto(dataUrl)) {
        setPhotoError('Photo could not be saved on this device (storage may be full).');
        return;
      }
      setProfilePhoto(dataUrl);
      notify('Profile photo updated.', 'success');
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'That photo could not be used. Please try another.'
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = () => {
    clearStoredProfilePhoto();
    setProfilePhoto('');
    setPhotoError('');
    notify('Profile photo removed.', 'info');
  };

  const roleBadge = (
    <span
      aria-label={`Workspace role: ${roleLabel(role)}`}
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${
        role === 'teacher'
          ? 'bg-violet-100 text-violet-800 ring-violet-300 dark:bg-violet-400/15 dark:text-violet-200 dark:ring-violet-400/40'
          : 'bg-blue-100 text-blue-800 ring-blue-300 dark:bg-blue-400/15 dark:text-blue-200 dark:ring-blue-400/40'
      }`}
    >
      {roleLabel(role)}
    </span>
  );
  const avatarName = effectiveName || 'Student';
  // Uploaded photo wins; then the chosen 3D avatar; then the account photo.
  const avatarSrc = profilePhoto || (!selectedAvatar ? profile?.photoURL || user?.photoURL || '' : '');
  const nameDirty = isProfileNameDirty(displayName, effectiveName);
  const nameCanSave = canSaveProfileName(displayName, effectiveName);

  const handleSaveName = async () => {
    // Explicit Submit/Save click only — no blur, debounce or autosave path
    // calls this.
    if (!nameCanSave) return;
    await updateUserSettings({ displayName: normalizeProfileName(displayName) });
  };

  const handleChooseAvatar = async (option: AvatarOption) => {
    if (!setStoredAvatar(option.id, role)) {
      notify('Avatar could not be saved on this device (storage may be full).', 'warning');
      return;
    }
    // The chosen avatar must be what profile/top bar show, so it replaces
    // any uploaded photo display (uploading a photo later replaces it back).
    if (profilePhoto) {
      clearStoredProfilePhoto();
      setProfilePhoto('');
    }
    setSelectedAvatar(option);
    await updateUserSettings({ avatarId: option.id });
    notify(`${option.label} avatar selected for ${roleLabel(role)} mode.`, 'success');
  };

  const handleRemoveAvatar = () => {
    clearStoredAvatar(role);
    setSelectedAvatar(null);
    notify('Avatar removed. Your photo or initials will show instead.', 'info');
  };

  const headerAvatar = avatarSrc ? (
    <img decoding="async"
      src={avatarSrc}
      alt="Your profile photo"
      referrerPolicy="no-referrer"
      className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-2 ring-[color:var(--accent)]/40 shadow-lg"
    />
  ) : selectedAvatar ? (
    <AvatarArt
      option={selectedAvatar}
      title={`${selectedAvatar.label} avatar`}
      className="h-16 w-16 shrink-0 rounded-2xl"
    />
  ) : (
    <span
      aria-hidden="true"
      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-blue-600 to-cyan-500 font-display text-xl font-black text-white shadow-lg"
    >
      {initialsForName(avatarName)}
    </span>
  );

  const nameField = (id: string, placeholder: string) => (
    <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
      <div className="flex flex-col sm:flex-row gap-2.5">
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <input
          id={id}
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          onKeyDown={(e) => {
            // Enter must not save either: only the Save Name click saves.
            if (e.key === 'Enter') e.preventDefault();
          }}
          maxLength={80}
          placeholder={placeholder}
          aria-describedby={`${id}-hint`}
          className="flex-1 min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          onClick={() => void handleSaveName()}
          disabled={!nameCanSave}
          className="min-h-[48px] rounded-xl btn-theme px-5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
        >
          Save Name
        </button>
        {nameDirty && (
          <button
            type="button"
            onClick={() => setDisplayName(effectiveName || '')}
            className="min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400" role="status">
        {nameDirty
          ? 'Unsaved changes — tap Save Name to save. Typing alone does not save.'
          : 'Type your name, then tap Save Name. It is not saved while typing.'}
      </p>
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="section-banner card-3d rounded-3xl p-5 sm:p-6">
        <SectionScene view="profile" />
        <h1 className="type-h1 font-display font-bold text-white">
          Profile &amp; Settings
        </h1>
        <p className="mt-1.5 type-body text-white/85">
          Manage your learning preferences, theme, privacy, and app installation.
        </p>
      </div>

      {/* Account Summary */}
      <section className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        {user ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                {headerAvatar}
                <div className="min-w-0">
                <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {profile?.displayName || user.displayName || 'Student'}
                  {roleBadge}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                <p className="mt-1 text-xs theme-accent-text font-mono tabular-nums">
                  Level {stats.level} ({stats.levelTitle}) · {stats.totalXp.toLocaleString()} XP · {stats.unlockedBadges.length} badges
                </p>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="self-start sm:self-auto min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>

            {nameField('profile-display-name', 'Display name')}
          </>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {headerAvatar}
              <div className="min-w-0">
              <h2 className="flex flex-wrap items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                {guestProfile.displayName.trim() || 'Guest Mode'}
                {roleBadge}
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Sign in to sync documents, chat history, quizzes, streaks, and badges across devices.
              </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="self-start sm:self-auto min-h-[44px] rounded-xl btn-theme px-5 text-xs font-semibold text-white whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        )}

        {!user && nameField('guest-display-name', 'Your name (saved on this device)')}

        {/* Profile photo picker (gallery + camera), stored on this device */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Profile Photo
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Add a photo from your gallery or take one with the camera. It is resized and
            saved on this device, and shown in the top bar.
          </p>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            aria-label="Choose a profile photo from your gallery"
            className="hidden"
            onChange={(e) => {
              void handlePhotoFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="Take a profile photo with the camera"
            className="hidden"
            onChange={(e) => {
              void handlePhotoFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl btn-theme px-4 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" aria-hidden="true" />
              {photoBusy ? 'Processing…' : profilePhoto ? 'Change from Gallery' : 'Add from Gallery'}
            </button>
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => cameraInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              Take Photo
            </button>
            {profilePhoto && (
              <button
                type="button"
                disabled={photoBusy}
                onClick={handleRemovePhoto}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-red-300 dark:border-red-800 px-4 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Remove
              </button>
            )}
          </div>
          {photoError && (
            <p role="alert" className="mt-2.5 text-xs font-semibold text-red-600 dark:text-red-400">
              {photoError}
            </p>
          )}
        </div>

        {/* 3D avatar picker: 5 boy + 5 girl for Student, same for Teacher */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Choose Your {roleLabel(role)} Avatar
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Animated 3D-style avatars. Your pick shows here and in the top bar, and is
                saved on this device for {roleLabel(role)} mode. Choosing an avatar replaces
                your photo display; uploading a photo replaces the avatar display.
              </p>
            </div>
            {selectedAvatar && (
              <button
                type="button"
                onClick={handleRemoveAvatar}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold cursor-pointer"
              >
                Remove Avatar
              </button>
            )}
          </div>
          {(['boy', 'girl'] as const).map((group) => (
            <div key={group} className="mt-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {role === 'teacher'
                  ? group === 'boy'
                    ? 'Male teacher avatars'
                    : 'Female teacher avatars'
                  : group === 'boy'
                    ? 'Boy avatars'
                    : 'Girl avatars'}
              </h4>
              <div className="mt-2 grid grid-cols-3 gap-2.5 min-[480px]:grid-cols-5">
                {avatarOptionsForRole(role)
                  .filter((option) => option.group === group)
                  .map((option) => {
                    const selected = selectedAvatar?.id === option.id && !profilePhoto;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        aria-label={`Choose ${option.label} avatar`}
                        onClick={() => void handleChooseAvatar(option)}
                        className={`relative flex min-h-[44px] flex-col items-center gap-1.5 rounded-2xl border p-2 transition-transform hover:-translate-y-0.5 cursor-pointer ${
                          selected
                            ? 'border-[color:var(--accent)] ring-2 ring-[color:var(--accent)]/50 bg-[color:var(--accent-soft)] dark:bg-slate-800'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
                        }`}
                      >
                        <AvatarArt option={option} className="h-16 w-16 rounded-2xl sm:h-20 sm:w-20" />
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          {option.label}
                        </span>
                        {selected && (
                          <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow">
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Preferences */}
      <section className="card-theme card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
        {/* Theme */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">Appearance</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between light and dark reading surfaces.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold text-slate-800 dark:text-slate-100"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
        </div>

        {/* Workspace Role — Teacher is behind the demo gate */}
        <div className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Workspace Role
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Student learning is open as usual. Teacher mode opens only after the teacher
                email and password login, and stays unlocked on this device until you lock it.
              </p>
            </div>
            <select
              aria-label="Workspace role"
              value={role}
              onChange={(e) => {
                const next = e.target.value as 'student' | 'teacher';
                if (next === 'teacher' && !teacherUnlocked) {
                  // Gate first: the role does not switch until login succeeds.
                  setShowTeacherGate(true);
                  return;
                }
                setShowTeacherGate(false);
                void updateUserSettings({ role: next });
              }}
              className="min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-medium text-slate-900 dark:text-slate-100 shrink-0"
            >
              <option value="student">Student</option>
              <option value="teacher">Teacher{teacherUnlocked ? '' : ' (locked)'}</option>
            </select>
          </div>

          {showTeacherGate && !teacherUnlocked && (
            <TeacherGate
              subtitle="Log in with the teacher email and password to switch to Teacher mode."
              onUnlocked={() => {
                setShowTeacherGate(false);
                setView('teacher');
              }}
            />
          )}

          {teacherUnlocked && (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setView('teacher')}
                className="min-h-[48px] rounded-xl btn-theme px-4 text-xs font-semibold text-white cursor-pointer"
              >
                Open Teacher Portal
              </button>
              <button
                type="button"
                onClick={() => void lockTeacher()}
                className="min-h-[48px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-semibold cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Lock Teacher Mode / Log Out
              </button>
            </div>
          )}
        </div>

        {/* Daily Study Goal */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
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
            value={dailyGoalMinutes}
            onChange={(e) =>
              updateUserSettings({ dailyGoalMinutes: Math.max(10, Math.min(480, Number(e.target.value) || 45)) })
            }
            className="w-24 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
          />
        </div>

        {/* Language */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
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
            className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-medium text-slate-900 dark:text-slate-100"
          >
            <option value="english">English</option>
            <option value="tamil">தமிழ் (Tamil)</option>
            <option value="simple_english">Simple English</option>
          </select>
        </div>

        {/* Leaderboard privacy */}
        {(
          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Show on Leaderboard
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Shares only your display name and study totals. Email is never shown.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Show my profile on the public leaderboard"
              checked={profile?.showOnLeaderboard ?? guestProfile.showOnLeaderboard}
              onChange={(e) => updateUserSettings({ showOnLeaderboard: e.target.checked })}
              className="w-5 h-5 accent-[var(--accent)]"
            />
          </div>
        )}

        {/* Notifications */}
        {(
          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daily Challenge Reminders
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Show gentle reminders when your daily knowledge challenge is ready.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Enable daily challenge reminders"
              checked={profile?.notificationsEnabled ?? guestProfile.notificationsEnabled}
              onChange={(e) => updateUserSettings({ notificationsEnabled: e.target.checked })}
              className="w-5 h-5 accent-[var(--accent)]"
            />
          </div>
        )}

        {/* PWA Install inside Settings */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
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
                const outcome = await install();
                if (outcome === 'unavailable' || outcome === 'dismissed') setShowInstallGuide(true);
              }}
              className="self-start sm:self-auto min-h-[44px] inline-flex items-center gap-2 rounded-xl btn-theme px-4 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {isIOS ? 'iOS Install Steps' : 'Install App'}
            </button>
          )}
        </div>
        <InstallGuideModal open={showInstallGuide} onClose={() => setShowInstallGuide(false)} />
      </section>

      {/* Danger Zone */}
      {user && (
        <section className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-red-700 dark:text-red-400">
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
              className="self-start sm:self-auto min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-red-300 dark:border-red-800 px-4 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Delete Account
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteAccount}
                className="min-h-[44px] rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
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
