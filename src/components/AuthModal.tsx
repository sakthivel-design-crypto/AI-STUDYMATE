import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Lock, Mail, User as UserIcon, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { friendlyAuthError } from '../utils/authErrors';
import { isInAppWebView, readSignInEnvironment } from '../utils/authRedirect';

type AuthMode = 'login' | 'signup' | 'forgot';
type BusyAction = 'google' | 'email' | null;

const inputClass =
  'w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    authModalMessage,
    authModalError,
    authModalInitialMode,
    closeAuthModal,
    signInGoogle,
    signInEmail,
    signUpEmail,
    resetPassword,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>(authModalInitialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const busyRef = useRef(false);
  const busy = busyAction !== null;

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalInitialMode);
      // Surface a failed Google redirect round-trip, if any.
      setError(authModalError || '');
      setInfo('');
    }
  }, [authModalOpen, authModalInitialMode, authModalError]);

  if (!authModalOpen) return null;

  const inWebView = isInAppWebView(readSignInEnvironment().userAgent);

  const handleGoogle = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError('');
    setInfo('');
    setBusyAction('google');
    let redirecting = false;
    try {
      const method = await signInGoogle();
      if (method === 'redirect') {
        redirecting = true;
        // Full-page redirect to Google is starting; keep the button in
        // its loading state until the browser leaves this page.
        setInfo('Opening Google sign-in…');
        return;
      }
      closeAuthModal();
    } catch (err) {
      setError(friendlyAuthError(err, 'google', window.location.hostname));
    } finally {
      // On redirect the page is leaving; stay in the loading state.
      if (!redirecting) {
        busyRef.current = false;
        setBusyAction(null);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your display name.');
      return;
    }
    busyRef.current = true;
    setBusyAction('email');
    try {
      if (mode === 'forgot') {
        await resetPassword(email);
        setInfo('Password reset link sent to your email address.');
      } else if (mode === 'signup') {
        await signUpEmail(name, email, password);
        closeAuthModal();
      } else {
        await signInEmail(email, password);
        closeAuthModal();
      }
    } catch (err) {
      setError(
        friendlyAuthError(
          err,
          mode === 'forgot' ? 'reset' : mode === 'signup' ? 'signup' : 'email',
          window.location.hostname
        )
      );
    } finally {
      busyRef.current = false;
      setBusyAction(null);
    }
  };

  const switchMode = (next: AuthMode) => {
    if (busy) return;
    setMode(next);
    setError('');
    setInfo('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to AI StudyMate"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 sm:p-4"
    >
      <div className="relative max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={closeAuthModal}
          disabled={busy}
          aria-label="Close sign in dialog"
          className="absolute right-3 top-3 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 pr-10">
          {mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Reset password'}
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {authModalMessage}
        </p>

        {mode !== 'forgot' && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              aria-busy={busyAction === 'google'}
              className="mt-6 w-full min-h-[52px] flex items-center justify-center gap-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-base font-semibold text-slate-800 dark:text-slate-100 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.99] transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {busyAction === 'google' ? (
                <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.45c-.28 1.5-1.12 2.77-2.38 3.62v3.01h3.85c2.25-2.08 3.58-5.14 3.58-8.84z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.85-3.01c-1.07.72-2.44 1.15-4.1 1.15-3.15 0-5.82-2.13-6.77-4.99H1.25v3.11C3.22 21.3 7.29 24 12 24z" />
                  <path fill="#FBBC05" d="M5.23 14.25c-.24-.72-.38-1.49-.38-2.25s.14-1.53.38-2.25V6.64H1.25A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.25 5.36l3.98-3.11z" />
                  <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.23 0 12 0 7.29 0 3.22 2.7 1.25 6.64l3.98 3.11C6.18 6.89 8.85 4.76 12 4.76z" />
                </svg>
              )}
              {busyAction === 'google' ? 'Opening Google…' : 'Continue with Google'}
            </button>
            {inWebView && (
              <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Tip: Google sign-in works best in Chrome or Safari. If it fails here,
                open this site in your browser and try again.
              </p>
            )}

            <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span>or use email</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Display name
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  required
                  disabled={busy}
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="auth-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                required
                disabled={busy}
                className={inputClass}
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={6}
                  required
                  disabled={busy}
                  className={inputClass}
                />
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm leading-relaxed text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
          {info && (
            <p role="status" className="rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-sm leading-relaxed text-emerald-700 dark:text-emerald-300">
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            aria-busy={busyAction === 'email'}
            className="btn-theme w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-blue-600 text-base font-semibold text-white transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {busyAction === 'email' && (
              <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
            )}
            {busyAction === 'email'
              ? 'Please wait…'
              : mode === 'login'
              ? 'Sign in'
              : mode === 'signup'
              ? 'Create account'
              : 'Send reset link'}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-400">
          {mode === 'login' ? (
            <>
              <button type="button" disabled={busy} onClick={() => switchMode('forgot')} className="min-h-[44px] hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-50">
                Forgot password?
              </button>
              <button type="button" disabled={busy} onClick={() => switchMode('signup')} className="min-h-[44px] font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50">
                Create account
              </button>
            </>
          ) : (
            <button type="button" disabled={busy} onClick={() => switchMode('login')} className="min-h-[44px] font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50">
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
