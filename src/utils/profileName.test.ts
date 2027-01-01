import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canSaveProfileName,
  isProfileNameDirty,
  normalizeProfileName,
  resolveProfileNameDraft,
} from './profileName';

test('typing only creates a dirty draft; save needs a changed non-empty name', () => {
  assert.equal(isProfileNameDirty('Vel', 'Vel'), false);
  assert.equal(isProfileNameDirty('Vel Kumar', 'Vel'), true);
  assert.equal(isProfileNameDirty('  Vel  ', 'Vel'), false);
  assert.equal(canSaveProfileName('Vel Kumar', 'Vel'), true);
  assert.equal(canSaveProfileName('Vel', 'Vel'), false);
  assert.equal(canSaveProfileName('   ', 'Vel'), false);
  assert.equal(normalizeProfileName('  Vel Kumar  '), 'Vel Kumar');
});

test('external saved-name refresh never overwrites an in-progress draft', () => {
  // User is typing "Vel Ku" while the saved name refreshes: draft kept.
  assert.equal(resolveProfileNameDraft('Vel Ku', 'Vel', 'Vel S'), 'Vel Ku');
  // No unsaved edit: input resyncs to the new saved name.
  assert.equal(resolveProfileNameDraft('Vel', 'Vel', 'Vel S'), 'Vel S');
  assert.equal(resolveProfileNameDraft('', '', 'Vel'), 'Vel');
});
