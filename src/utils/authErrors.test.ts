import test from 'node:test';
import assert from 'node:assert/strict';
import {
  friendlyAuthError,
  getAuthErrorCode,
  shouldFallbackToRedirect,
} from './authErrors';

const fbError = (code: string) =>
  Object.assign(new Error(`Firebase: Error (${code}).`), { code });

test('getAuthErrorCode reads code property, message, and junk', () => {
  assert.equal(getAuthErrorCode(fbError('auth/popup-blocked')), 'auth/popup-blocked');
  assert.equal(
    getAuthErrorCode(new Error('Firebase: Error (auth/network-request-failed).')),
    'auth/network-request-failed'
  );
  assert.equal(getAuthErrorCode(new Error('boom')), '');
  assert.equal(getAuthErrorCode(null), '');
  assert.equal(getAuthErrorCode(undefined), '');
});

test('unauthorized-domain explains the domain must be added', () => {
  const msg = friendlyAuthError(fbError('auth/unauthorized-domain'), 'google');
  assert.match(msg, /not allowed on this website/i);
  assert.match(msg, /Authorized domains/);
});

test('operation-not-allowed wording depends on provider', () => {
  assert.match(
    friendlyAuthError(fbError('auth/operation-not-allowed'), 'google'),
    /Google sign-in is not switched on/
  );
  assert.match(
    friendlyAuthError(fbError('auth/operation-not-allowed'), 'email'),
    /Email sign-in is not switched on/
  );
});

test('popup, network, credential and misc errors are friendly', () => {
  assert.match(friendlyAuthError(fbError('auth/popup-blocked'), 'google'), /blocked/);
  assert.match(friendlyAuthError(fbError('auth/popup-closed-by-user'), 'google'), /cancelled/);
  assert.match(friendlyAuthError(fbError('auth/network-request-failed')), /internet/);
  assert.match(friendlyAuthError(fbError('auth/invalid-credential')), /Incorrect email or password/);
  assert.match(friendlyAuthError(fbError('auth/email-already-in-use'), 'signup'), /already exists/);
  assert.match(friendlyAuthError(fbError('auth/weak-password'), 'signup'), /6 characters/);
  assert.match(friendlyAuthError(fbError('auth/invalid-email')), /email/);
  assert.match(friendlyAuthError(fbError('auth/too-many-requests')), /wait/);
  assert.match(
    friendlyAuthError(fbError('auth/account-exists-with-different-credential'), 'google'),
    /different sign-in method/
  );
});

test('unknown errors fall back to a safe generic message', () => {
  assert.match(friendlyAuthError(new Error('???'), 'google'), /Google sign-in could not/);
  assert.match(friendlyAuthError(null), /Could not complete sign-in/);
  // Never leak raw SDK text
  assert.doesNotMatch(friendlyAuthError(fbError('auth/unauthorized-domain'), 'google'), /Firebase: Error/);
});

test('only popup-environment failures auto-fallback to redirect', () => {
  assert.equal(shouldFallbackToRedirect(fbError('auth/popup-blocked')), true);
  assert.equal(
    shouldFallbackToRedirect(fbError('auth/operation-not-supported-in-this-environment')),
    true
  );
  // User cancelled on purpose -> do not trap them in a redirect
  assert.equal(shouldFallbackToRedirect(fbError('auth/popup-closed-by-user')), false);
  assert.equal(shouldFallbackToRedirect(fbError('auth/cancelled-popup-request')), false);
  // Console/config problems fail identically via redirect
  assert.equal(shouldFallbackToRedirect(fbError('auth/unauthorized-domain')), false);
  assert.equal(shouldFallbackToRedirect(fbError('auth/operation-not-allowed')), false);
  assert.equal(shouldFallbackToRedirect(fbError('auth/network-request-failed')), false);
});

test('unauthorized-domain names the exact domain to add', () => {
  const msg = friendlyAuthError(
    fbError('auth/unauthorized-domain'),
    'google',
    'ai-studymate-henna.vercel.app'
  );
  assert.match(msg, /ai-studymate-henna\.vercel\.app/);
  assert.match(msg, /Add domain/);
  assert.match(msg, /no redeploy/);
});
