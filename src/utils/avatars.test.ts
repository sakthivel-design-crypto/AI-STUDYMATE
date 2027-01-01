import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AVATAR_OPTIONS,
  avatarOptionsForRole,
  avatarStorageKey,
  clearStoredAvatar,
  findAvatarOption,
  getStoredAvatar,
  setStoredAvatar,
  type AvatarStorage,
} from './avatars';

function fakeStorage(): AvatarStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

test('student and teacher each get 5 boy + 5 girl avatars', () => {
  for (const role of ['student', 'teacher'] as const) {
    const options = avatarOptionsForRole(role);
    assert.equal(options.length, 10, role);
    assert.equal(options.filter((o) => o.group === 'boy').length, 5, role);
    assert.equal(options.filter((o) => o.group === 'girl').length, 5, role);
  }
  const ids = AVATAR_OPTIONS.map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length, 'ids unique');
  for (const option of AVATAR_OPTIONS) {
    assert.ok(option.label.length > 0);
    assert.ok(option.bg[0].startsWith('#') && option.bg[1].startsWith('#'));
  }
});

test('selection persists per role and survives reload', () => {
  const storage = fakeStorage();
  assert.equal(getStoredAvatar('student', storage), null);
  assert.equal(setStoredAvatar('student-girl-2', 'student', storage), true);
  assert.equal(setStoredAvatar('teacher-boy-1', 'teacher', storage), true);
  assert.equal(storage.map.get(avatarStorageKey('student')), 'student-girl-2');
  // Reload: each role restores its own pick.
  assert.equal(getStoredAvatar('student', storage)?.label, 'Ananya');
  assert.equal(getStoredAvatar('teacher', storage)?.label, 'Mr. Arun');
  clearStoredAvatar('student', storage);
  assert.equal(getStoredAvatar('student', storage), null);
  assert.equal(getStoredAvatar('teacher', storage)?.id, 'teacher-boy-1');
});

test('unknown or wrong-role avatar ids are refused', () => {
  const storage = fakeStorage();
  assert.equal(setStoredAvatar('nope', 'student', storage), false);
  assert.equal(setStoredAvatar('teacher-girl-1', 'student', storage), false);
  assert.equal(findAvatarOption('teacher-girl-1', 'student'), null);
  assert.equal(findAvatarOption('teacher-girl-1', 'teacher')?.label, 'Ms. Lakshmi');
  storage.map.set(avatarStorageKey('student'), 'teacher-boy-3');
  assert.equal(getStoredAvatar('student', storage), null);
});
