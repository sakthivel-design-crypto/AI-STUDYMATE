/**
 * Workspace role helpers (Student / Teacher).
 *
 * The effective role shown everywhere (Profile select + badge, Navigation,
 * Dashboard) is: signed-in profile role if present, otherwise the guest
 * role. The guest role is persisted in localStorage so choosing Teacher
 * (or back to Student) as a guest survives a reload — previously it lived
 * only in React state and the Profile select ignored it entirely, so the
 * select always snapped back to "student" for guests.
 */
import type { UserRole } from '../types';

export const GUEST_ROLE_KEY = 'studymate_guest_role_v1';

export interface UserRoleStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): UserRoleStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Accept only the two real roles; anything else (stale/garbage) is null. */
export function parseUserRole(value: unknown): UserRole | null {
  return value === 'student' || value === 'teacher' ? value : null;
}

/**
 * Effective role for display and gating: the signed-in profile wins, then
 * the (persisted) guest choice, then the student default.
 */
export function resolveEffectiveRole(
  profileRole: UserRole | null | undefined,
  guestRole: UserRole | null | undefined
): UserRole {
  return parseUserRole(profileRole) ?? parseUserRole(guestRole) ?? 'student';
}

export function roleLabel(role: UserRole): 'Student' | 'Teacher' {
  return role === 'teacher' ? 'Teacher' : 'Student';
}

/** Guest role restored from localStorage (student when unset/invalid). */
export function getStoredGuestRole(
  storage: UserRoleStorage | null = defaultStorage()
): UserRole {
  try {
    return parseUserRole(storage?.getItem(GUEST_ROLE_KEY)) ?? 'student';
  } catch {
    return 'student';
  }
}

/** Persist the guest role. Returns false when storage is unavailable/full. */
export function setStoredGuestRole(
  role: UserRole,
  storage: UserRoleStorage | null = defaultStorage()
): boolean {
  const parsed = parseUserRole(role);
  if (!parsed || !storage) return false;
  try {
    storage.setItem(GUEST_ROLE_KEY, parsed);
    return true;
  } catch {
    return false;
  }
}
