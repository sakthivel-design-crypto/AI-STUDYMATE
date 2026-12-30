import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveViewFromHash,
  shouldAutoRedirectFromLandingOnSessionHydration,
  shouldNavigateAfterExplicitAuth,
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
