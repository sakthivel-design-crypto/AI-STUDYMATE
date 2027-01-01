/**
 * Profile display-name draft rules (AI StudyMate v17, part C).
 *
 * Typing in the name field only edits a local draft. The saved name changes
 * exclusively when the user explicitly clicks Submit / Save Name — never on
 * blur, never on a debounce/autosave, and an external refresh of the saved
 * name must not overwrite a draft the user is still typing.
 */

export const PROFILE_NAME_MAX_LENGTH = 80;

export function normalizeProfileName(value: string | null | undefined): string {
  return (value ?? '').trim().slice(0, PROFILE_NAME_MAX_LENGTH);
}

/** True when the draft differs from the saved name (unsaved changes). */
export function isProfileNameDirty(
  draft: string | null | undefined,
  saved: string | null | undefined
): boolean {
  return normalizeProfileName(draft) !== normalizeProfileName(saved);
}

/** Save is allowed only for a non-empty draft that actually changed. */
export function canSaveProfileName(
  draft: string | null | undefined,
  saved: string | null | undefined
): boolean {
  return normalizeProfileName(draft).length > 0 && isProfileNameDirty(draft, saved);
}

/**
 * What the input should show when the saved name changes elsewhere:
 * keep the user's in-progress draft; only resync when there is no
 * unsaved edit.
 */
export function resolveProfileNameDraft(
  currentDraft: string,
  previousSaved: string,
  nextSaved: string
): string {
  if (isProfileNameDirty(currentDraft, previousSaved)) return currentDraft;
  return nextSaved;
}
