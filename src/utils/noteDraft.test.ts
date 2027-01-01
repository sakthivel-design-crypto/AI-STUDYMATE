import test from 'node:test';
import assert from 'node:assert/strict';
import { draftFromNote, isBlankNote, isNoteDraftDirty } from './noteDraft';
import type { NoteItem } from '../types';

const saved: NoteItem = {
  id: 'note_1',
  ownerId: 'guest',
  title: 'Physics',
  folder: 'Science',
  tags: ['optics', 'exam'],
  content: 'Lens formula',
  bookmarked: false,
  sourceKind: 'manual',
  createdAt: '2026-12-31T00:00:00.000Z',
  updatedAt: '2026-12-31T00:00:00.000Z',
};

test('unchanged draft is not dirty (tag spacing normalized)', () => {
  assert.equal(isNoteDraftDirty(draftFromNote(saved), saved), false);
  assert.equal(
    isNoteDraftDirty({ ...draftFromNote(saved), tagsText: 'optics,exam' }, saved),
    false,
  );
});

test('any field edit marks the draft unsaved', () => {
  const base = draftFromNote(saved);
  assert.equal(isNoteDraftDirty({ ...base, content: 'Lens formula + mirror' }, saved), true);
  assert.equal(isNoteDraftDirty({ ...base, title: 'Physics 2' }, saved), true);
  assert.equal(isNoteDraftDirty({ ...base, bookmarked: true }, saved), true);
  assert.equal(isNoteDraftDirty({ ...base, folder: 'Exams' }, saved), true);
});

test('blank untouched note is detected so New Note reuses it', () => {
  const blank: NoteItem = {
    ...saved,
    title: 'Untitled Study Note',
    tags: [],
    content: '',
  };
  assert.equal(isBlankNote(blank), true);
  assert.equal(isBlankNote(saved), false);
  assert.equal(isBlankNote({ ...blank, content: 'written' }), false);
});
