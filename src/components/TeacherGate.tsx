import React, { useState } from 'react';
import { KeyRound, Lock, Mail } from 'lucide-react';
import { useApp } from '../context/AppContext';

/**
 * TeacherGate — demo login that must be passed before the Teacher Portal
 * opens or the workspace role switches to Teacher. Wrong credentials show
 * an inline error and nothing opens; a successful unlock persists in
 * localStorage (see utils/teacherGate.ts) until teacher mode is locked.
 */
export const TeacherGate: React.FC<{
  onUnlocked?: () => void;
  /** Extra line under the heading (e.g. where the user was headed). */
  subtitle?: string;
}> = ({ onUnlocked, subtitle }) => {
  const { unlockTeacher, setView } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await unlockTeacher(email, password);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPassword('');
      onUnlocked?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Teacher login"
      className="card-theme card-3d mx-auto w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-blue-600 to-cyan-500 text-white shadow-lg">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Teacher Login
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {subtitle || 'Enter the teacher email and password to open the Teacher Portal.'}
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="teacher-gate-email" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Teacher email
        </label>
        <div className="relative mt-1">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            id="teacher-gate-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError('');
            }}
            placeholder="Teacher@gmail.com"
            className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <div>
        <label htmlFor="teacher-gate-password" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Teacher password
        </label>
        <div className="relative mt-1">
          <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            id="teacher-gate-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError('');
            }}
            placeholder="Enter teacher password"
            className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl btn-theme text-sm font-bold text-white disabled:opacity-60 cursor-pointer"
      >
        <Lock className="h-4 w-4" aria-hidden="true" />
        {busy ? 'Checking…' : 'Unlock Teacher Portal'}
      </button>

      <button
        type="button"
        onClick={() => setView('dashboard')}
        className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
      >
        Continue as Student
      </button>
      <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
        Student learning stays open as usual — only the Teacher Portal is locked.
      </p>
    </form>
  );
};
