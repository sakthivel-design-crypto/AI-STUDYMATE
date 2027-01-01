import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUEST_ROLE_KEY,
  getStoredGuestRole,
  parseUserRole,
  resolveEffectiveRole,
  roleLabel,
  setStoredGuestRole,
  type UserRoleStorage,
} from './userRole';

function fakeStorage(): UserRoleStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

test('parseUserRole accepts only student/teacher', () => {
  assert.equal(parseUserRole('student'), 'student');
  assert.equal(parseUserRole('teacher'), 'teacher');
  assert.equal(parseUserRole('admin'), null);
  assert.equal(parseUserRole(''), null);
  assert.equal(parseUserRole(null), null);
  assert.equal(parseUserRole(undefined), null);
});

test('resolveEffectiveRole: profile wins, then guest, then student', () => {
  // Signed in: profile role is effective even if guest choice differs.
  assert.equal(resolveEffectiveRole('teacher', 'student'), 'teacher');
  assert.equal(resolveEffectiveRole('student', 'teacher'), 'student');
  // Guest: the guest choice is effective (the old select bug hid this).
  assert.equal(resolveEffectiveRole(null, 'teacher'), 'teacher');
  assert.equal(resolveEffectiveRole(undefined, 'teacher'), 'teacher');
  assert.equal(resolveEffectiveRole(null, 'student'), 'student');
  // Nothing set: student default.
  assert.equal(resolveEffectiveRole(null, null), 'student');
  assert.equal(resolveEffectiveRole(undefined, undefined), 'student');
});

test('guest role persists in storage and is restored (reload)', () => {
  const storage = fakeStorage();
  assert.equal(getStoredGuestRole(storage), 'student');
  assert.equal(setStoredGuestRole('teacher', storage), true);
  assert.equal(storage.map.get(GUEST_ROLE_KEY), 'teacher');
  // Simulated reload: a fresh read returns the saved choice.
  assert.equal(getStoredGuestRole(storage), 'teacher');
  // Switching back to student persists too.
  assert.equal(setStoredGuestRole('student', storage), true);
  assert.equal(getStoredGuestRole(storage), 'student');
});

test('stored garbage / unavailable storage falls back to student', () => {
  const storage = fakeStorage();
  storage.map.set(GUEST_ROLE_KEY, 'superuser');
  assert.equal(getStoredGuestRole(storage), 'student');
  assert.equal(getStoredGuestRole(null), 'student');
  assert.equal(setStoredGuestRole('teacher', null), false);
  const throwing: UserRoleStorage = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('full'); },
    removeItem: () => undefined,
  };
  assert.equal(getStoredGuestRole(throwing), 'student');
  assert.equal(setStoredGuestRole('teacher', throwing), false);
});

test('roleLabel renders the badge text', () => {
  assert.equal(roleLabel('student'), 'Student');
  assert.equal(roleLabel('teacher'), 'Teacher');
});
