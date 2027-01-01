import type { NoteItem } from '../types';

export interface NoteDraftFields {
  title: string;
  folder: string;
  tagsText: string;
  content: string;
  linkedDocId: string;
  bookmarked: boolean;
}

export function draftFromNote(note: NoteItem): NoteDraftFields {
  return {
    title: note.title,
    folder: note.folder,
    tagsText: note.tags.join(', '),
    content: note.content,
    linkedDocId: note.linkedDocId || '',
    bookmarked: note.bookmarked,
  };
}

/** Normalized form a draft takes once saved (mirrors the editor's save). */
export function normalizeDraft(draft: NoteDraftFields): NoteDraftFields {
  return {
    title: draft.title.trim() || 'Untitled Note',
    folder: draft.folder.trim() || 'General',
    tagsText: draft.tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10)
      .join(', '),
    content: draft.content,
    linkedDocId: draft.linkedDocId,
    bookmarked: draft.bookmarked,
  };
}

/** True when the editor draft differs from the last saved note. */
export function isNoteDraftDirty(draft: NoteDraftFields, saved: NoteItem): boolean {
  const next = normalizeDraft(draft);
  const prev = normalizeDraft(draftFromNote(saved));
  return (
    next.title !== prev.title ||
    next.folder !== prev.folder ||
    next.tagsText !== prev.tagsText ||
    next.content !== prev.content ||
    next.linkedDocId !== prev.linkedDocId ||
    next.bookmarked !== prev.bookmarked
  );
}

/** A freshly created, still-empty note — reused instead of stacking blanks. */
export function isBlankNote(note: NoteItem): boolean {
  return (
    !note.content.trim() &&
    note.tags.length === 0 &&
    !note.bookmarked &&
    !note.linkedDocId &&
    (note.title === 'Untitled Study Note' || note.title === 'Untitled Note')
  );
}
