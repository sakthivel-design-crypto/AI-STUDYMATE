import type { AppView } from '../types';

export const VALID_APP_VIEWS: ReadonlySet<AppView> = new Set([
  'landing',
  'home',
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
]);

export function resolveViewFromHash(hash: string): AppView {
  const raw = hash.replace(/^#\/?/, '').split('?')[0] as AppView;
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
