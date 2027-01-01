import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEACHER_SESSION_KEY,
  checkTeacherCredentials,
  isTeacherSessionUnlocked,
  lockTeacherSession,
  unlockTeacherSession,
  type TeacherGateStorage,
} from './teacherGate';

function fakeStorage(): TeacherGateStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

test('only Teacher@gmail.com / 1234 opens the gate', () => {
  assert.deepEqual(checkTeacherCredentials('Teacher@gmail.com', '1234'), { ok: true });
  // Email is trimmed + case-insensitive; password is exact.
  assert.equal(checkTeacherCredentials('  teacher@GMAIL.com ', '1234').ok, true);
  assert.equal(checkTeacherCredentials('Teacher@gmail.com', '12345').ok, false);
  assert.equal(checkTeacherCredentials('Teacher@gmail.com', ' 1234').ok, false);
  assert.equal(checkTeacherCredentials('student@gmail.com', '1234').ok, false);
  assert.equal(checkTeacherCredentials('', '1234').ok, false);
  assert.equal(checkTeacherCredentials('Teacher@gmail.com', '').ok, false);
  assert.equal(checkTeacherCredentials(null, null).ok, false);
});

test('wrong credentials error and do not create a session', () => {
  const storage = fakeStorage();
  const result = unlockTeacherSession('Teacher@gmail.com', 'wrong', storage);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /Wrong teacher email or password/);
  assert.equal(isTeacherSessionUnlocked(storage), false);
  assert.equal(storage.map.has(TEACHER_SESSION_KEY), false);
});

test('session persists across reload until locked', () => {
  const storage = fakeStorage();
  assert.equal(isTeacherSessionUnlocked(storage), false);
  assert.equal(unlockTeacherSession('Teacher@gmail.com', '1234', storage).ok, true);
  // Simulated reload: fresh read of the same storage is still unlocked.
  assert.equal(isTeacherSessionUnlocked(storage), true);
  lockTeacherSession(storage);
  assert.equal(isTeacherSessionUnlocked(storage), false);
});

test('garbage / foreign stored session stays locked', () => {
  const storage = fakeStorage();
  storage.map.set(TEACHER_SESSION_KEY, 'not-json');
  assert.equal(isTeacherSessionUnlocked(storage), false);
  storage.map.set(TEACHER_SESSION_KEY, JSON.stringify({ email: 'someone@else.com' }));
  assert.equal(isTeacherSessionUnlocked(storage), false);
  assert.equal(isTeacherSessionUnlocked(null), false);
});
