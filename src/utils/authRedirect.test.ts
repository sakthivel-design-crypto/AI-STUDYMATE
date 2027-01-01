import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decideGoogleSignInMethod,
  isInAppWebView,
  parsePendingGoogleAuth,
  resolveViewFromHash,
  serializePendingGoogleAuth,
  shouldAutoRedirectFromLandingOnSessionHydration,
  shouldNavigateAfterExplicitAuth,
  type SignInEnvironment,
} from './authRedirect';

test('root URL and empty or unknown hashes resolve to public landing view', () => {
  assert.equal(resolveViewFromHash(''), 'landing');
  assert.equal(resolveViewFromHash('#'), 'landing');
  assert.equal(resolveViewFromHash('#/'), 'landing');
  assert.equal(resolveViewFromHash('#/landing'), 'landing');
  assert.equal(resolveViewFromHash('#/nonexistent-route'), 'landing');
});

test('explicit internal hash routes preserve their target view', () => {
  assert.equal(resolveViewFromHash('#/dashboard'), 'dashboard');
  assert.equal(resolveViewFromHash('#dashboard'), 'dashboard');
  assert.equal(resolveViewFromHash('#/youtube'), 'youtube');
  assert.equal(resolveViewFromHash('#/teacher?tab=classes'), 'teacher');
  // Legacy Welcome/Home showcase now lands on the Dashboard.
  assert.equal(resolveViewFromHash('#/home'), 'dashboard');
});

test('session hydration on landing never auto-redirects existing sessions', () => {
  assert.equal(shouldAutoRedirectFromLandingOnSessionHydration(), false);
});

test('only explicit login/signup on landing navigates user to dashboard', () => {
  // Existing session resolved passively (explicitAuthPending = false) -> no redirect
  assert.equal(
    shouldNavigateAfterExplicitAuth({
      hasUser: true,
      explicitAuthPending: false,
      currentView: 'landing',
    }),
    false
  );

  // Explicit login/signup completed while on landing -> enter dashboard
  assert.equal(
    shouldNavigateAfterExplicitAuth({
      hasUser: true,
      explicitAuthPending: true,
      currentView: 'landing',
    }),
    true
  );

  // Explicit login/signup completed while already inside an internal route -> keep internal route
  assert.equal(
    shouldNavigateAfterExplicitAuth({
      hasUser: true,
      explicitAuthPending: true,
      currentView: 'documents',
    }),
    false
  );

  // Failed/cancelled auth -> no redirect
  assert.equal(
    shouldNavigateAfterExplicitAuth({
      hasUser: false,
      explicitAuthPending: true,
      currentView: 'landing',
    }),
    false
  );
});

const desktopChrome: SignInEnvironment = {
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  maxTouchPoints: 0,
  innerWidth: 1440,
  displayModeStandalone: false,
  iosStandalone: false,
};

test('desktop browser uses popup sign-in', () => {
  assert.equal(decideGoogleSignInMethod(desktopChrome), 'popup');
  // Large touch laptop stays on popup
  assert.equal(
    decideGoogleSignInMethod({ ...desktopChrome, maxTouchPoints: 10 }),
    'popup'
  );
});

test('mobile browsers use redirect sign-in', () => {
  assert.equal(
    decideGoogleSignInMethod({
      ...desktopChrome,
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36',
      maxTouchPoints: 5,
      innerWidth: 412,
    }),
    'redirect'
  );
  assert.equal(
    decideGoogleSignInMethod({
      ...desktopChrome,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
      maxTouchPoints: 5,
      innerWidth: 390,
    }),
    'redirect'
  );
  // iPadOS reporting as Macintosh with touch
  assert.equal(
    decideGoogleSignInMethod({
      ...desktopChrome,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      maxTouchPoints: 5,
      innerWidth: 1180,
    }),
    'redirect'
  );
  // Small touch screen even with an unknown UA
  assert.equal(
    decideGoogleSignInMethod({ ...desktopChrome, userAgent: 'CustomBrowser', maxTouchPoints: 5, innerWidth: 360 }),
    'redirect'
  );
});

test('installed PWA (standalone) always uses redirect, even on desktop UA', () => {
  assert.equal(
    decideGoogleSignInMethod({ ...desktopChrome, displayModeStandalone: true }),
    'redirect'
  );
  assert.equal(
    decideGoogleSignInMethod({ ...desktopChrome, iosStandalone: true }),
    'redirect'
  );
});

test('in-app webviews use redirect and are detected', () => {
  const fb =
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36 [FBAN/FB4A;FBAV/460.0;]';
  assert.equal(isInAppWebView(fb), true);
  assert.equal(isInAppWebView(desktopChrome.userAgent), false);
  assert.equal(
    decideGoogleSignInMethod({ ...desktopChrome, userAgent: fb, innerWidth: 412, maxTouchPoints: 5 }),
    'redirect'
  );
});

test('pending google auth flag round-trips and expires', () => {
  const now = 1_800_000_000_000;
  const raw = serializePendingGoogleAuth({
    startedAt: now,
    pendingAction: { type: 'ask_ai', docId: 'doc1', question: 'What is this?' },
  });
  assert.deepEqual(parsePendingGoogleAuth(raw, now + 60_000), {
    startedAt: now,
    pendingAction: { type: 'ask_ai', docId: 'doc1', question: 'What is this?' },
  });
  // Stale (>30 min), malformed and missing flags are ignored
  assert.equal(parsePendingGoogleAuth(raw, now + 31 * 60_000), null);
  assert.equal(parsePendingGoogleAuth('not json', now), null);
  assert.equal(parsePendingGoogleAuth(null, now), null);
  assert.equal(parsePendingGoogleAuth('{"startedAt":"x"}', now), null);
  // Bad pendingAction shape is dropped, flag itself kept
  assert.deepEqual(
    parsePendingGoogleAuth(JSON.stringify({ startedAt: now, pendingAction: { type: 'nope' } }), now),
    { startedAt: now, pendingAction: null }
  );
});
