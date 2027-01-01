/**
 * Teacher mode demo gate (AI StudyMate v17, part C).
 *
 * Only the demo teacher credentials open the Teacher Portal. This is a
 * client-side demo gate (not real security): a successful unlock is kept in
 * localStorage so the teacher session survives reloads until the teacher
 * explicitly locks / logs out of teacher mode. Students are unaffected —
 * every other view works exactly as before, and the effective workspace
 * role only becomes "teacher" while this session is unlocked (enforced in
 * AppContext, including for role switches from Profile & Settings).
 */

export const TEACHER_GATE_EMAIL = 'Teacher@gmail.com';
export const TEACHER_GATE_PASSWORD = '1234';

export const TEACHER_SESSION_KEY = 'studymate_teacher_session_v1';
export const TEACHER_SESSION_EVENT = 'studymate-teacher-session-changed';

export interface TeacherGateStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): TeacherGateStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export type TeacherGateResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Pure credential check. Email is trimmed and case-insensitive
 * (" teacher@GMAIL.com " works); the password must match exactly.
 */
export function checkTeacherCredentials(
  email: string | null | undefined,
  password: string | null | undefined
): TeacherGateResult {
  const normalizedEmail = (email ?? '').trim().toLowerCase();
  if (!normalizedEmail) {
    return { ok: false, error: 'Enter the teacher email to open the Teacher Portal.' };
  }
  if (!password) {
    return { ok: false, error: 'Enter the teacher password to open the Teacher Portal.' };
  }
  if (normalizedEmail !== TEACHER_GATE_EMAIL.toLowerCase() || password !== TEACHER_GATE_PASSWORD) {
    return {
      ok: false,
      error: 'Wrong teacher email or password. Check the details and try again.',
    };
  }
  return { ok: true };
}

function announceTeacherSessionChanged(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event(TEACHER_SESSION_EVENT));
    }
  } catch {
    // Non-browser environment (tests): nothing to announce to.
  }
}

/** True when a previously unlocked teacher session is stored on this device. */
export function isTeacherSessionUnlocked(
  storage: TeacherGateStorage | null = defaultStorage()
): boolean {
  try {
    const raw = storage?.getItem(TEACHER_SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { email?: unknown; unlockedAt?: unknown };
    return (
      typeof parsed?.email === 'string' &&
      parsed.email.trim().toLowerCase() === TEACHER_GATE_EMAIL.toLowerCase()
    );
  } catch {
    return false;
  }
}

/**
 * Validate credentials and, on success, persist the teacher session.
 * Returns the validation result so the gate form can show the error.
 */
export function unlockTeacherSession(
  email: string,
  password: string,
  storage: TeacherGateStorage | null = defaultStorage()
): TeacherGateResult {
  const result = checkTeacherCredentials(email, password);
  if (!result.ok) return result;
  try {
    storage?.setItem(
      TEACHER_SESSION_KEY,
      JSON.stringify({ email: TEACHER_GATE_EMAIL, unlockedAt: new Date().toISOString() })
    );
  } catch {
    // Storage full/blocked: the in-memory unlock still applies for this tab;
    // it just will not survive a reload.
  }
  announceTeacherSessionChanged();
  return { ok: true };
}

/** Lock teacher mode: forget the stored session (logout from teacher mode). */
export function lockTeacherSession(
  storage: TeacherGateStorage | null = defaultStorage()
): void {
  try {
    storage?.removeItem(TEACHER_SESSION_KEY);
  } catch {
    // ignore — the caller clears in-memory state regardless
  }
  announceTeacherSessionChanged();
}
