/**
 * Pure Pomodoro / focus-timer logic (AI StudyMate v7, part B).
 * The FocusTimer component owns the clock, beep and vibration; everything
 * testable (presets, formatting, ring math, session log) lives here.
 */

export const FOCUS_MINUTES_KEY = 'studymate-focus-minutes';
export const FOCUS_LOG_KEY = 'studymate-focus-log';
export const FOCUS_LOG_MAX_ENTRIES = 100;

export type FocusSessionKind = 'focus' | 'break';

export interface FocusPreset {
  id: string;
  label: string;
  minutes: number;
  kind: FocusSessionKind;
}

export const FOCUS_PRESETS: FocusPreset[] = [
  { id: 'focus-25', label: 'Focus 25', minutes: 25, kind: 'focus' },
  { id: 'break-5', label: 'Break 5', minutes: 5, kind: 'break' },
];

export const CUSTOM_MINUTES_MIN = 1;
export const CUSTOM_MINUTES_MAX = 180;

export interface FocusSessionEntry {
  /** ISO timestamp of when the session completed. */
  completedAt: string;
  /** Local YYYY-MM-DD of completion, for "today" totals. */
  dateKey: string;
  minutes: number;
  kind: FocusSessionKind;
}

/** Clamp a user-typed custom duration to a sane whole-minute range. */
export function clampCustomMinutes(value: number): number {
  if (!Number.isFinite(value)) return 25;
  return Math.min(CUSTOM_MINUTES_MAX, Math.max(CUSTOM_MINUTES_MIN, Math.round(value)));
}

/** Seconds -> "MM:SS" (hours shown as e.g. "90:00" for long customs). */
export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** 0 at start, 1 when finished. */
export function progressFraction(remainingSeconds: number, totalSeconds: number): number {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return 0;
  const elapsed = totalSeconds - Math.max(0, remainingSeconds);
  return Math.min(1, Math.max(0, elapsed / totalSeconds));
}

/** SVG ring stroke-dashoffset for a given progress fraction. */
export function ringDashOffset(fraction: number, circumference: number): number {
  const safeFraction = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const safeCircumference = Math.max(0, Number.isFinite(circumference) ? circumference : 0);
  return safeCircumference * (1 - safeFraction);
}

/** Local YYYY-MM-DD key (not UTC, so "today" matches the student's day). */
export function dateKeyFor(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isFocusSessionEntry(value: unknown): value is FocusSessionEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.completedAt === 'string' &&
    typeof entry.dateKey === 'string' &&
    typeof entry.minutes === 'number' &&
    Number.isFinite(entry.minutes) &&
    entry.minutes > 0 &&
    (entry.kind === 'focus' || entry.kind === 'break')
  );
}

/** Parse the stored session log; corrupt data degrades to an empty log. */
export function parseFocusLog(raw: string | null | undefined): FocusSessionEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isFocusSessionEntry).slice(-FOCUS_LOG_MAX_ENTRIES);
  } catch {
    return [];
  }
}

/** Append a completed session, keeping only the most recent entries. */
export function addFocusSession(
  log: FocusSessionEntry[],
  entry: FocusSessionEntry,
  maxEntries: number = FOCUS_LOG_MAX_ENTRIES
): FocusSessionEntry[] {
  const cap = Math.max(1, Math.floor(maxEntries) || FOCUS_LOG_MAX_ENTRIES);
  return [...log, entry].slice(-cap);
}

/** Total completed focus minutes (breaks never count as focus). */
export function totalFocusMinutes(log: FocusSessionEntry[]): number {
  return log
    .filter((entry) => entry.kind === 'focus')
    .reduce((sum, entry) => sum + entry.minutes, 0);
}

/** Completed focus minutes on one local day. */
export function focusMinutesOn(log: FocusSessionEntry[], dateKey: string): number {
  return log
    .filter((entry) => entry.kind === 'focus' && entry.dateKey === dateKey)
    .reduce((sum, entry) => sum + entry.minutes, 0);
}

export function makeFocusSession(
  minutes: number,
  kind: FocusSessionKind,
  completedAt: Date = new Date()
): FocusSessionEntry {
  return {
    completedAt: completedAt.toISOString(),
    dateKey: dateKeyFor(completedAt),
    minutes: Math.max(1, Math.round(minutes)),
    kind,
  };
}

/* ------------------------------------------------------------------ */
/* Custom focus/break pairs + named saved presets (persisted locally)  */
/* ------------------------------------------------------------------ */

export const FOCUS_SAVED_PRESETS_KEY = 'studymate-focus-saved-presets-v1';
export const FOCUS_SAVED_PRESETS_MAX = 12;
export const BREAK_MINUTES_MIN = 1;
export const BREAK_MINUTES_MAX = 60;
export const PRESET_NAME_MAX = 40;

export interface FocusCyclePreset {
  id: string;
  label: string;
  focusMinutes: number;
  breakMinutes: number;
}

/** Built-in focus→break cycles; Classic 25/5 stays the default. */
export const FOCUS_CYCLE_PRESETS: FocusCyclePreset[] = [
  { id: 'classic-25-5', label: 'Classic 25/5', focusMinutes: 25, breakMinutes: 5 },
  { id: 'deep-50-10', label: 'Deep 50/10', focusMinutes: 50, breakMinutes: 10 },
  { id: 'sprint-15-3', label: 'Sprint 15/3', focusMinutes: 15, breakMinutes: 3 },
];

export interface SavedFocusPreset {
  id: string;
  name: string;
  focusMinutes: number;
  breakMinutes: number;
}

/** Clamp a break duration to a sane whole-minute range. */
export function clampBreakMinutes(value: number): number {
  if (!Number.isFinite(value)) return 5;
  return Math.min(BREAK_MINUTES_MAX, Math.max(BREAK_MINUTES_MIN, Math.round(value)));
}

/** Next phase in the focus→break cycle. */
export function nextPhase(kind: FocusSessionKind): FocusSessionKind {
  return kind === 'focus' ? 'break' : 'focus';
}

export function normalizePresetName(name: string, focusMinutes: number, breakMinutes: number): string {
  const trimmed = (name ?? '').trim().replace(/\s+/g, ' ').slice(0, PRESET_NAME_MAX);
  return trimmed || `My ${clampCustomMinutes(focusMinutes)}/${clampBreakMinutes(breakMinutes)}`;
}

export function makeSavedPreset(
  name: string,
  focusMinutes: number,
  breakMinutes: number,
  id?: string
): SavedFocusPreset {
  const focus = clampCustomMinutes(focusMinutes);
  const brk = clampBreakMinutes(breakMinutes);
  return {
    id: id && id.trim() ? id : `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: normalizePresetName(name, focus, brk),
    focusMinutes: focus,
    breakMinutes: brk,
  };
}

function isSavedPreset(value: unknown): value is SavedFocusPreset {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === 'string' && p.id.trim().length > 0 &&
    typeof p.name === 'string' &&
    typeof p.focusMinutes === 'number' && Number.isFinite(p.focusMinutes) &&
    typeof p.breakMinutes === 'number' && Number.isFinite(p.breakMinutes)
  );
}

/** Parse saved presets; corrupt data degrades to none, values are clamped. */
export function parseSavedPresets(raw: string | null | undefined): SavedFocusPreset[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: SavedFocusPreset[] = [];
    for (const item of parsed) {
      if (!isSavedPreset(item) || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(makeSavedPreset(item.name, item.focusMinutes, item.breakMinutes, item.id));
      if (out.length >= FOCUS_SAVED_PRESETS_MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Insert a new preset or replace the one with the same id (edit). Pure. */
export function upsertSavedPreset(
  presets: SavedFocusPreset[],
  preset: SavedFocusPreset
): SavedFocusPreset[] {
  const clean = makeSavedPreset(preset.name, preset.focusMinutes, preset.breakMinutes, preset.id);
  const index = presets.findIndex((p) => p.id === clean.id);
  if (index >= 0) {
    const next = [...presets];
    next[index] = clean;
    return next;
  }
  return [...presets, clean].slice(-FOCUS_SAVED_PRESETS_MAX);
}

export function removeSavedPreset(presets: SavedFocusPreset[], id: string): SavedFocusPreset[] {
  return presets.filter((p) => p.id !== id);
}

/* ------------------------------------------------------------------ */
/* In-progress timer state (survives refresh / app close)              */
/* ------------------------------------------------------------------ */

export const FOCUS_TIMER_STATE_KEY = 'studymate-focus-timer-state-v1';

export interface FocusTimerState {
  kind: FocusSessionKind;
  focusMinutes: number;
  breakMinutes: number;
  /** Epoch ms when the running phase ends; null when paused/idle. */
  endAt: number | null;
  /** Seconds left when paused/idle. */
  remainingSeconds: number;
  running: boolean;
}

export interface RestoredFocusTimer extends FocusTimerState {
  /** True when a running phase finished while the app was closed. */
  expired: boolean;
}

/**
 * Parse + normalize a stored in-progress timer. A running timer's remaining
 * time is recomputed from its end timestamp; if it already finished while
 * away, `expired` is true so the component can log the completed session.
 */
export function parseFocusTimerState(
  raw: string | null | undefined,
  now: number = Date.now()
): RestoredFocusTimer | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<FocusTimerState>;
    const focusMinutes = clampCustomMinutes(Number(p.focusMinutes));
    const breakMinutes = clampBreakMinutes(Number(p.breakMinutes));
    const kind: FocusSessionKind = p.kind === 'break' ? 'break' : 'focus';
    const total = (kind === 'focus' ? focusMinutes : breakMinutes) * 60;
    if (p.running && typeof p.endAt === 'number' && Number.isFinite(p.endAt)) {
      const remaining = Math.round((p.endAt - now) / 1000);
      if (remaining <= 0) {
        return { kind, focusMinutes, breakMinutes, endAt: null, remainingSeconds: 0, running: false, expired: true };
      }
      return {
        kind, focusMinutes, breakMinutes, endAt: p.endAt,
        remainingSeconds: Math.min(total, remaining), running: true, expired: false,
      };
    }
    const remainingSeconds =
      typeof p.remainingSeconds === 'number' && Number.isFinite(p.remainingSeconds)
        ? Math.max(0, Math.min(total, Math.round(p.remainingSeconds)))
        : total;
    return { kind, focusMinutes, breakMinutes, endAt: null, remainingSeconds, running: false, expired: false };
  } catch {
    return null;
  }
}
