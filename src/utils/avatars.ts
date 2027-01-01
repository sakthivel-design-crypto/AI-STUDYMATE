/**
 * 3D-style avatar catalog + per-role selection storage
 * (AI StudyMate v17, part C).
 *
 * Students get 5 boy + 5 girl avatars; teachers get the same counts
 * (5 male + 5 female teacher avatars). Avatars are rich layered SVG art
 * (see components/AvatarArt.tsx) — gradient scene, glossy spheres, shaded
 * hair/outfit, animated float/glow/blink — so there are no image assets to
 * download or stage at all (0 KB each, well under the 92 KB budget).
 *
 * The selection is stored per role in localStorage (student and teacher
 * keep their own avatar) and announced with AVATAR_EVENT so the top bar
 * updates immediately. Signed-in users also save the id on their profile
 * (`avatarId`) when possible; localStorage stays the source of truth.
 */
import type { UserRole } from '../types';

export type AvatarGroup = 'boy' | 'girl';
export type AvatarHairStyle =
  | 'short'
  | 'spiky'
  | 'curly'
  | 'sidepart'
  | 'bun'
  | 'long'
  | 'bob'
  | 'ponytail'
  | 'waves';
export type AvatarAccessory =
  | 'glasses'
  | 'headphones'
  | 'cap'
  | 'bow'
  | 'earrings'
  | 'tie'
  | 'scarf'
  | 'none';

export interface AvatarOption {
  id: string;
  role: UserRole;
  group: AvatarGroup;
  label: string;
  /** Scene gradient [from, to]. */
  bg: [string, string];
  /** Glowing orb / accent colour. */
  accent: string;
  skin: string;
  skinShade: string;
  hair: string;
  hairStyle: AvatarHairStyle;
  outfit: string;
  outfitShade: string;
  accessory: AvatarAccessory;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  /* ---------------- Student boys ---------------- */
  { id: 'student-boy-1', role: 'student', group: 'boy', label: 'Aarav', bg: ['#2563eb', '#7c3aed'], accent: '#38bdf8', skin: '#f2c49b', skinShade: '#d99a68', hair: '#1f2430', hairStyle: 'short', outfit: '#2563eb', outfitShade: '#1e40af', accessory: 'none' },
  { id: 'student-boy-2', role: 'student', group: 'boy', label: 'Kabir', bg: ['#0d9488', '#22c55e'], accent: '#a3e635', skin: '#c68642', skinShade: '#9c6527', hair: '#111827', hairStyle: 'spiky', outfit: '#f59e0b', outfitShade: '#b45309', accessory: 'headphones' },
  { id: 'student-boy-3', role: 'student', group: 'boy', label: 'Rohan', bg: ['#7c3aed', '#db2777'], accent: '#f0abfc', skin: '#ffdbac', skinShade: '#e0ac69', hair: '#3b2314', hairStyle: 'curly', outfit: '#db2777', outfitShade: '#9d174d', accessory: 'glasses' },
  { id: 'student-boy-4', role: 'student', group: 'boy', label: 'Vikram', bg: ['#ea580c', '#f59e0b'], accent: '#fde68a', skin: '#8d5524', skinShade: '#6b3f16', hair: '#0f172a', hairStyle: 'sidepart', outfit: '#0f766e', outfitShade: '#115e59', accessory: 'cap' },
  { id: 'student-boy-5', role: 'student', group: 'boy', label: 'Arjun', bg: ['#0891b2', '#2563eb'], accent: '#67e8f9', skin: '#e0ac69', skinShade: '#b97f45', hair: '#241611', hairStyle: 'short', outfit: '#7c3aed', outfitShade: '#5b21b6', accessory: 'glasses' },
  /* ---------------- Student girls ---------------- */
  { id: 'student-girl-1', role: 'student', group: 'girl', label: 'Priya', bg: ['#db2777', '#f59e0b'], accent: '#fbcfe8', skin: '#f2c49b', skinShade: '#d99a68', hair: '#1f2430', hairStyle: 'long', outfit: '#db2777', outfitShade: '#9d174d', accessory: 'bow' },
  { id: 'student-girl-2', role: 'student', group: 'girl', label: 'Ananya', bg: ['#7c3aed', '#2563eb'], accent: '#c4b5fd', skin: '#c68642', skinShade: '#9c6527', hair: '#111827', hairStyle: 'ponytail', outfit: '#2563eb', outfitShade: '#1e40af', accessory: 'earrings' },
  { id: 'student-girl-3', role: 'student', group: 'girl', label: 'Meera', bg: ['#0d9488', '#0891b2'], accent: '#5eead4', skin: '#ffdbac', skinShade: '#e0ac69', hair: '#3b2314', hairStyle: 'bob', outfit: '#0d9488', outfitShade: '#0f766e', accessory: 'glasses' },
  { id: 'student-girl-4', role: 'student', group: 'girl', label: 'Divya', bg: ['#f59e0b', '#ef4444'], accent: '#fed7aa', skin: '#8d5524', skinShade: '#6b3f16', hair: '#0f172a', hairStyle: 'bun', outfit: '#f59e0b', outfitShade: '#b45309', accessory: 'earrings' },
  { id: 'student-girl-5', role: 'student', group: 'girl', label: 'Kavya', bg: ['#2563eb', '#06b6d4'], accent: '#a5f3fc', skin: '#e0ac69', skinShade: '#b97f45', hair: '#241611', hairStyle: 'waves', outfit: '#0891b2', outfitShade: '#155e75', accessory: 'headphones' },
  /* ---------------- Teacher (male) ---------------- */
  { id: 'teacher-boy-1', role: 'teacher', group: 'boy', label: 'Mr. Arun', bg: ['#1e3a8a', '#7c3aed'], accent: '#93c5fd', skin: '#f2c49b', skinShade: '#d99a68', hair: '#1f2430', hairStyle: 'sidepart', outfit: '#1e3a8a', outfitShade: '#172554', accessory: 'tie' },
  { id: 'teacher-boy-2', role: 'teacher', group: 'boy', label: 'Mr. Karthik', bg: ['#065f46', '#0d9488'], accent: '#6ee7b7', skin: '#c68642', skinShade: '#9c6527', hair: '#111827', hairStyle: 'short', outfit: '#065f46', outfitShade: '#022c22', accessory: 'glasses' },
  { id: 'teacher-boy-3', role: 'teacher', group: 'boy', label: 'Mr. Raj', bg: ['#7f1d1d', '#ea580c'], accent: '#fdba74', skin: '#ffdbac', skinShade: '#e0ac69', hair: '#374151', hairStyle: 'curly', outfit: '#7f1d1d', outfitShade: '#450a0a', accessory: 'tie' },
  { id: 'teacher-boy-4', role: 'teacher', group: 'boy', label: 'Mr. Imran', bg: ['#312e81', '#2563eb'], accent: '#a5b4fc', skin: '#8d5524', skinShade: '#6b3f16', hair: '#0f172a', hairStyle: 'short', outfit: '#312e81', outfitShade: '#1e1b4b', accessory: 'glasses' },
  { id: 'teacher-boy-5', role: 'teacher', group: 'boy', label: 'Mr. Deepak', bg: ['#831843', '#7c3aed'], accent: '#f9a8d4', skin: '#e0ac69', skinShade: '#b97f45', hair: '#241611', hairStyle: 'spiky', outfit: '#831843', outfitShade: '#500724', accessory: 'scarf' },
  /* ---------------- Teacher (female) ---------------- */
  { id: 'teacher-girl-1', role: 'teacher', group: 'girl', label: 'Ms. Lakshmi', bg: ['#831843', '#db2777'], accent: '#fbcfe8', skin: '#f2c49b', skinShade: '#d99a68', hair: '#1f2430', hairStyle: 'bun', outfit: '#831843', outfitShade: '#500724', accessory: 'earrings' },
  { id: 'teacher-girl-2', role: 'teacher', group: 'girl', label: 'Ms. Sara', bg: ['#134e4a', '#0891b2'], accent: '#99f6e4', skin: '#c68642', skinShade: '#9c6527', hair: '#111827', hairStyle: 'long', outfit: '#134e4a', outfitShade: '#042f2e', accessory: 'glasses' },
  { id: 'teacher-girl-3', role: 'teacher', group: 'girl', label: 'Ms. Nisha', bg: ['#713f12', '#f59e0b'], accent: '#fde68a', skin: '#ffdbac', skinShade: '#e0ac69', hair: '#3b2314', hairStyle: 'waves', outfit: '#713f12', outfitShade: '#422006', accessory: 'scarf' },
  { id: 'teacher-girl-4', role: 'teacher', group: 'girl', label: 'Ms. Fatima', bg: ['#1e3a8a', '#0891b2'], accent: '#bae6fd', skin: '#8d5524', skinShade: '#6b3f16', hair: '#0f172a', hairStyle: 'ponytail', outfit: '#1e3a8a', outfitShade: '#172554', accessory: 'earrings' },
  { id: 'teacher-girl-5', role: 'teacher', group: 'girl', label: 'Ms. Revathi', bg: ['#581c87', '#db2777'], accent: '#e9d5ff', skin: '#e0ac69', skinShade: '#b97f45', hair: '#241611', hairStyle: 'bob', outfit: '#581c87', outfitShade: '#3b0764', accessory: 'glasses' },
];

export function avatarOptionsForRole(role: UserRole): AvatarOption[] {
  return AVATAR_OPTIONS.filter((option) => option.role === role);
}

export function findAvatarOption(
  id: string | null | undefined,
  role?: UserRole
): AvatarOption | null {
  if (!id) return null;
  const found = AVATAR_OPTIONS.find((option) => option.id === id) ?? null;
  if (!found) return null;
  if (role && found.role !== role) return null;
  return found;
}

export const AVATAR_EVENT = 'studymate-avatar-changed';

export function avatarStorageKey(role: UserRole): string {
  return `studymate-avatar-${role}-v1`;
}

export interface AvatarStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): AvatarStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function announceAvatarChanged(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event(AVATAR_EVENT));
    }
  } catch {
    // Non-browser environment (tests).
  }
}

/** Selected avatar for a role, or null when none/invalid for that role. */
export function getStoredAvatar(
  role: UserRole,
  storage: AvatarStorage | null = defaultStorage()
): AvatarOption | null {
  try {
    return findAvatarOption(storage?.getItem(avatarStorageKey(role)), role);
  } catch {
    return null;
  }
}

/**
 * Persist the selection for its role and notify listeners (top bar).
 * Refuses unknown ids and ids that belong to the other role.
 */
export function setStoredAvatar(
  avatarId: string,
  role: UserRole,
  storage: AvatarStorage | null = defaultStorage()
): boolean {
  const option = findAvatarOption(avatarId, role);
  if (!option || !storage) return false;
  try {
    storage.setItem(avatarStorageKey(role), option.id);
  } catch {
    return false;
  }
  announceAvatarChanged();
  return true;
}

export function clearStoredAvatar(
  role: UserRole,
  storage: AvatarStorage | null = defaultStorage()
): void {
  try {
    storage?.removeItem(avatarStorageKey(role));
  } catch {
    // ignore
  }
  announceAvatarChanged();
}
