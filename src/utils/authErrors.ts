/**
 * Friendly, short auth error messages.
 *
 * Firebase Auth errors carry a stable `code` (e.g. `auth/popup-blocked`).
 * We map those codes to simple English a student can act on, instead of
 * showing raw SDK messages. Pure functions so they are unit-testable.
 */

export type AuthErrorContext = 'google' | 'email' | 'signup' | 'reset';

/** Extract the Firebase error code (`auth/...`) from any thrown value. */
export function getAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object') {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && code.startsWith('auth/')) return code;
  }
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const match = raw.match(/auth\/[a-z0-9-]+/i);
  return match ? match[0].toLowerCase() : '';
}

/**
 * Popup failures where automatically retrying with a full-page redirect
 * is the right move. Deliberately NOT included:
 * - `auth/popup-closed-by-user` / `auth/cancelled-popup-request`: the user
 *   chose to close/cancel; auto-redirecting would trap them.
 * - `auth/unauthorized-domain` / `auth/operation-not-allowed`: redirect
 *   would fail the same way; these need a Firebase Console fix.
 */
export function shouldFallbackToRedirect(err: unknown): boolean {
  const code = getAuthErrorCode(err);
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  );
}

export function friendlyAuthError(
  err: unknown,
  context: AuthErrorContext = 'email',
  /** Current site hostname, named in the unauthorized-domain fix hint. */
  hostname?: string
): string {
  const code = getAuthErrorCode(err);

  switch (code) {
    case 'auth/unauthorized-domain': {
      const domain = hostname?.trim() || 'this site\'s domain';
      return `Google sign-in is not allowed on this website yet (auth/unauthorized-domain). Fix: the site owner must open Firebase Console → Authentication → Settings → Authorized domains → Add domain, and add "${domain}" exactly (no https://, no path). Each domain needs its own entry — production, preview and localhost are separate. Then try again; no redeploy is needed.`;
    }
    case 'auth/operation-not-allowed':
      return context === 'google'
        ? 'Google sign-in is not switched on yet. The site owner must enable Google in Firebase Console (Authentication → Sign-in method).'
        : 'Email sign-in is not switched on yet. Please use Google sign-in, or the site owner must enable Email/Password in Firebase Console.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Please allow popups for this site, or try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled before it finished. Tap the button again when you are ready.';
    case 'auth/network-request-failed':
      return 'No internet connection. Check your network and try again.';
    case 'auth/too-many-requests':
      return 'Too many tries. Please wait a few minutes and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Try signing in with email and password instead.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return context === 'reset'
        ? 'We could not find an account with this email.'
        : 'Incorrect email or password. Please check and try again.';
    case 'auth/invalid-email':
      return 'That email address does not look correct. Please check it.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    case 'auth/requires-recent-login':
      return 'For safety, please sign in again and retry.';
    case 'auth/web-storage-unsupported':
    case 'auth/operation-not-supported-in-this-environment':
      return 'Sign-in is not supported in this browser window. Please open this site in Chrome or Safari and try again.';
    case 'auth/internal-error':
      return 'Something went wrong on our side. Please try again in a moment.';
    default:
      return context === 'google'
        ? 'Google sign-in could not be completed. Please try again.'
        : 'Could not complete sign-in. Please check your details and try again.';
  }
}
