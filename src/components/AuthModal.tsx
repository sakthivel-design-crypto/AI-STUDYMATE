import React, { useEffect, useState } from 'react';
import { Lock, Mail, User as UserIcon, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

type AuthMode = 'login' | 'signup' | 'forgot';

function readableAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/invalid-credential') || raw.includes('wrong-password')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Please choose a password of at least 6 characters.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console. Please use Google Sign-In or enable Email/Password under Firebase Authentication > Sign-in method.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Sign-in window was closed before completing.';
  }
  return 'Could not complete sign-in. Please verify your details and try again.';
}

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    authModalMessage,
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalInitialMode);
      setError('');
      setInfo('');
    }
  }, [authModalOpen, authModalInitialMode]);

  if (!authModalOpen) return null;

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await signInGoogle();
      closeAuthModal();
    } catch (err) {
      setError(readableAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        await resetPassword(email);
        setInfo('Password reset link sent to your email address.');
      } else if (mode === 'signup') {
        if (!name.trim()) {
          setError('Please enter your display name.');
          setBusy(false);
          return;
        }
        await signUpEmail(name, email, password);
        closeAuthModal();
      } else {
        await signInEmail(email, password);
        closeAuthModal();
      }
    } catch (err) {
      setError(readableAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to AI StudyMate"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 pr-8">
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
              className="mt-6 w-full min-h-[44px] flex items-center justify-center gap-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-750 transition-colors disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.45c-.28 1.5-1.12 2.77-2.38 3.62v3.01h3.85c2.25-2.08 3.58-5.14 3.58-8.84z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.85-3.01c-1.07.72-2.44 1.15-4.1 1.15-3.15 0-5.82-2.13-6.77-4.99H1.25v3.11C3.22 21.3 7.29 24 12 24z" />
                <path fill="#FBBC05" d="M5.23 14.25c-.24-.72-.38-1.49-.38-2.25s.14-1.53.38-2.25V6.64H1.25A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.25 5.36l3.98-3.11z" />
                <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.23 0 12 0 7.29 0 3.22 2.7 1.25 6.64l3.98 3.11C6.18 6.89 8.85 4.76 12 4.76z" />
              </svg>
              Continue with Google
            </button>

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
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  required
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                required
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={6}
                  required
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
          {info && (
            <p role="status" className="rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60"
          >
            {busy
              ? 'Please wait…'
              : mode === 'login'
              ? 'Sign in'
              : mode === 'signup'
              ? 'Create account'
              : 'Send reset link'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          {mode === 'login' ? (
            <>
              <button type="button" onClick={() => { setMode('forgot'); setError(''); setInfo(''); }} className="hover:text-blue-600 dark:hover:text-blue-400">
                Forgot password?
              </button>
              <button type="button" onClick={() => { setMode('signup'); setError(''); setInfo(''); }} className="font-medium text-blue-600 dark:text-blue-400 hover:underline">
                Create account
              </button>
            </>
          ) : (
            <button type="button" onClick={() => { setMode('login'); setError(''); setInfo(''); }} className="font-medium text-blue-600 dark:text-blue-400 hover:underline">
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
