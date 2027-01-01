import type { AppView } from '../types';

export const VALID_APP_VIEWS: ReadonlySet<AppView> = new Set([
  'landing',
  'dashboard',
  'learning',
  'documents',
  'subjects',
  'youtube',
  'notes',
  'tutor',
  'assignments',
  'evaluation',
  'quizzes',
  'flashcards',
  'planner',
  'analytics',
  'teacher',
  'achievements',
  'daily',
  'leaderboard',
  'profile',
  'photo-doubt',
  'spin-learn',
  'focus-timer',
  'exam-countdown',
  'progress-card',
  'timetable',
]);

export function resolveViewFromHash(hash: string): AppView {
  const raw = hash.replace(/^#\/?/, '').split('?')[0] as AppView;
  // Legacy Welcome/Home showcase was merged into the Dashboard.
  if ((raw as string) === 'home') return 'dashboard';
  if (VALID_APP_VIEWS.has(raw)) return raw;
  return 'landing';
}

export function shouldAutoRedirectFromLandingOnSessionHydration(): boolean {
  // Never auto-redirect visitors away from the public landing page when
  // Firebase Auth resolves an existing session. Navigation to the workspace
  // must happen only via explicit user action.
  return false;
}

export function shouldNavigateAfterExplicitAuth(params: {
  hasUser: boolean;
  explicitAuthPending: boolean;
  currentView: AppView;
}): boolean {
  return (
    params.hasUser &&
    params.explicitAuthPending &&
    params.currentView === 'landing'
  );
}

/* ------------------------------------------------------------------ */
/* Google sign-in method decision: popup vs full-page redirect        */
/* ------------------------------------------------------------------ */

export type GoogleSignInMethod = 'popup' | 'redirect';

export interface SignInEnvironment {
  userAgent: string;
  maxTouchPoints: number;
  innerWidth: number;
  /** Installed PWA: matchMedia('(display-mode: standalone)') etc. */
  displayModeStandalone: boolean;
  /** iOS Safari home-screen app: navigator.standalone === true. */
  iosStandalone: boolean;
}

const IN_APP_WEBVIEW_PATTERN =
  /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|WhatsApp|Telegram|Twitter|Snapchat|TikTok|musical_ly|; wv\)/i;

export function isInAppWebView(userAgent: string): boolean {
  return IN_APP_WEBVIEW_PATTERN.test(userAgent);
}

export function isIOSDevice(env: Pick<SignInEnvironment, 'userAgent' | 'maxTouchPoints'>): boolean {
  if (/iPhone|iPad|iPod/i.test(env.userAgent)) return true;
  // iPadOS 13+ reports as Macintosh but has touch points.
  return /Macintosh/i.test(env.userAgent) && env.maxTouchPoints > 1;
}

export function isMobileDevice(env: SignInEnvironment): boolean {
  if (isIOSDevice(env)) return true;
  if (/Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(env.userAgent)) return true;
  // Small touch screen (phones / small tablets in portrait).
  return env.maxTouchPoints > 0 && env.innerWidth > 0 && env.innerWidth <= 820;
}

/**
 * Popups are unreliable on mobile browsers, in installed PWAs (standalone
 * display mode has no popup window to return to) and in in-app webviews,
 * so those use signInWithRedirect. Desktop browsers keep the popup, which
 * preserves in-page state.
 */
export function decideGoogleSignInMethod(env: SignInEnvironment): GoogleSignInMethod {
  if (env.displayModeStandalone || env.iosStandalone) return 'redirect';
  if (isInAppWebView(env.userAgent)) return 'redirect';
  if (isMobileDevice(env)) return 'redirect';
  return 'popup';
}

/** Read the live browser environment (browser-only; safe defaults elsewhere). */
export function readSignInEnvironment(): SignInEnvironment {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      userAgent: '',
      maxTouchPoints: 0,
      innerWidth: 0,
      displayModeStandalone: false,
      iosStandalone: false,
    };
  }
  let standalone = false;
  try {
    standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches;
  } catch {
    standalone = false;
  }
  return {
    userAgent: navigator.userAgent || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    innerWidth: window.innerWidth || 0,
    displayModeStandalone: standalone,
    iosStandalone:
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
  };
}

/* ------------------------------------------------------------------ */
/* Pending redirect sign-in flag (survives the Google round-trip)     */
/* ------------------------------------------------------------------ */

export const PENDING_GOOGLE_AUTH_KEY = 'ai-studymate:pending-google-auth';
/** A redirect round-trip should finish well within this window. */
export const PENDING_GOOGLE_AUTH_TTL_MS = 30 * 60 * 1000;

export interface PendingGoogleAuth {
  startedAt: number;
  pendingAction?: { type: 'ask_ai'; docId: string; question?: string } | null;
}

export function serializePendingGoogleAuth(pending: PendingGoogleAuth): string {
  return JSON.stringify(pending);
}

/** Parse a stored flag; returns null when missing, malformed or stale. */
export function parsePendingGoogleAuth(
  raw: string | null,
  now: number = Date.now()
): PendingGoogleAuth | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PendingGoogleAuth>;
    if (typeof parsed.startedAt !== 'number') return null;
    if (now - parsed.startedAt > PENDING_GOOGLE_AUTH_TTL_MS) return null;
    const action = parsed.pendingAction;
    const pendingAction =
      action && action.type === 'ask_ai' && typeof action.docId === 'string'
        ? {
            type: 'ask_ai' as const,
            docId: action.docId,
            question: typeof action.question === 'string' ? action.question : undefined,
          }
        : null;
    return { startedAt: parsed.startedAt, pendingAction };
  } catch {
    return null;
  }
}
