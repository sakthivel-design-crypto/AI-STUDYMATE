/**
 * Pure persistence helpers (no Firebase / DOM imports, unit-testable):
 *
 * - Versioned localStorage payloads with legacy (unversioned v1) migration.
 * - Quota-tiered writes: try the full payload, then progressively pruned
 *   tiers, so a full localStorage degrades gracefully instead of silently
 *   dropping *everything* (the old behaviour: one QuotaExceededError and
 *   no guest data at all was saved).
 * - Union merges used when guest data meets the signed-in cloud copy, so
 *   signing in never replaces (loses) guest work.
 * - Streak derivation from activity dates for guests (no cloud profile).
 */

export const STORAGE_PAYLOAD_VERSION = 2;

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Wrap a payload with version + timestamp for future migrations. */
export function wrapVersioned<T extends Record<string, unknown>>(
  data: T,
  savedAt: string = new Date().toISOString()
): T & { version: number; savedAt: string } {
  return { ...data, version: STORAGE_PAYLOAD_VERSION, savedAt };
}

/**
 * Parse a stored payload. Legacy payloads (written before versioning, i.e.
 * no `version` field) are accepted as version 1 and returned as-is so the
 * caller can migrate fields; corrupt / non-object JSON returns null.
 */
export function parseVersioned(
  raw: string | null
): { version: number; data: Record<string, unknown> } | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const data = parsed as Record<string, unknown>;
    const version =
      typeof data.version === 'number' && Number.isFinite(data.version)
        ? data.version
        : 1;
    return { version, data };
  } catch {
    return null;
  }
}

/**
 * Write the first tier that fits. `tiers` are thunks so expensive pruning
 * only runs when the fuller payload actually fails. Returns the tier index
 * written, or -1 when storage is unavailable / every tier failed.
 */
export function writeWithQuotaFallback(
  storage: KeyValueStorage | null,
  key: string,
  tiers: Array<() => unknown>
): number {
  if (!storage) return -1;
  for (let i = 0; i < tiers.length; i += 1) {
    try {
      storage.setItem(key, JSON.stringify(tiers[i]()));
      return i;
    } catch {
      // Quota exceeded or storage blocked: try the next, smaller tier.
    }
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* Union merges (guest + cloud / cache)                                */
/* ------------------------------------------------------------------ */

function stampOf(item: unknown): string {
  if (!item || typeof item !== 'object') return '';
  const o = item as Record<string, unknown>;
  for (const field of ['updatedAt', 'createdAt', 'submittedAt']) {
    if (typeof o[field] === 'string') return o[field] as string;
  }
  return '';
}

export interface MergeResult<T> {
  merged: T[];
  /** Items present only in `local` (candidates to upload to the cloud). */
  localOnly: T[];
}

/**
 * Union two collections by id. On conflict the newer `updatedAt`/`createdAt`
 * wins; ties keep the `remote` copy (the cloud/cache copy is never a
 * quota-truncated local copy). Order: remote order first, then local-only
 * items in their local order — callers re-sort where they need to.
 */
export function mergeById<T extends { id: string }>(
  remote: T[],
  local: T[]
): MergeResult<T> {
  const byId = new Map<string, T>();
  for (const item of remote) {
    if (item && typeof item.id === 'string') byId.set(item.id, item);
  }
  const localOnly: T[] = [];
  for (const item of local) {
    if (!item || typeof item.id !== 'string') continue;
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      localOnly.push(item);
    } else if (stampOf(item) > stampOf(existing)) {
      byId.set(item.id, item);
    }
  }
  return { merged: Array.from(byId.values()), localOnly };
}

/** Union daily-challenge records by dateKey (newer createdAt wins). */
export function mergeDailyRecords<
  T extends { dateKey: string; createdAt: string },
>(remote: T[], local: T[]): MergeResult<T> {
  const byKey = new Map<string, T>();
  for (const item of remote) byKey.set(item.dateKey, item);
  const localOnly: T[] = [];
  for (const item of local) {
    const existing = byKey.get(item.dateKey);
    if (!existing) {
      byKey.set(item.dateKey, item);
      localOnly.push(item);
    } else if (item.createdAt > existing.createdAt) {
      byKey.set(item.dateKey, item);
    }
  }
  return { merged: Array.from(byKey.values()), localOnly };
}

export interface PlannerLike {
  schedule: Array<{ id: string }>;
  goals: Array<{ id: string }>;
  exams: Array<{ id: string }>;
  updatedAt: string;
}

/**
 * Union planner sub-lists by id so guest exams/schedule/goals survive
 * sign-in even when a cloud planner already exists. For same-id conflicts
 * the side with the newer planner `updatedAt` wins. `changed` is true when
 * the merge added local items the cloud copy did not have.
 */
export function mergePlanner<P extends PlannerLike>(
  remote: P,
  local: P
): { merged: P; changed: boolean } {
  const localNewer = (local.updatedAt || '') > (remote.updatedAt || '');
  const pick = <T extends { id: string }>(r: T[], l: T[]) =>
    localNewer ? mergeById(l, r).merged : mergeById(r, l).merged;
  const schedule = pick(remote.schedule, local.schedule);
  const goals = pick(remote.goals, local.goals);
  const exams = pick(remote.exams, local.exams);
  const changed =
    schedule.length !== remote.schedule.length ||
    goals.length !== remote.goals.length ||
    exams.length !== remote.exams.length ||
    localNewer;
  return {
    merged: {
      ...remote,
      schedule,
      goals,
      exams,
      updatedAt: localNewer ? local.updatedAt : remote.updatedAt,
    } as P,
    changed,
  };
}

/* ------------------------------------------------------------------ */
/* Guest profile settings + streak                                     */
/* ------------------------------------------------------------------ */

export interface GuestProfileSettings {
  displayName: string;
  dailyGoalMinutes: number;
  notificationsEnabled: boolean;
  showOnLeaderboard: boolean;
  selectedSubjects: string[];
}

export function defaultGuestProfile(): GuestProfileSettings {
  return {
    displayName: '',
    dailyGoalMinutes: 45,
    notificationsEnabled: true,
    showOnLeaderboard: true,
    selectedSubjects: ['physics', 'data_analytics', 'ai', 'algebra'],
  };
}

/** Validate/migrate a stored guest-profile blob (missing in legacy v1). */
export function parseGuestProfile(value: unknown): GuestProfileSettings {
  const base = defaultGuestProfile();
  if (!value || typeof value !== 'object') return base;
  const o = value as Record<string, unknown>;
  return {
    displayName:
      typeof o.displayName === 'string' ? o.displayName.slice(0, 80) : '',
    dailyGoalMinutes:
      typeof o.dailyGoalMinutes === 'number' && Number.isFinite(o.dailyGoalMinutes)
        ? Math.max(10, Math.min(480, Math.floor(o.dailyGoalMinutes)))
        : base.dailyGoalMinutes,
    notificationsEnabled:
      typeof o.notificationsEnabled === 'boolean'
        ? o.notificationsEnabled
        : base.notificationsEnabled,
    showOnLeaderboard:
      typeof o.showOnLeaderboard === 'boolean'
        ? o.showOnLeaderboard
        : base.showOnLeaderboard,
    selectedSubjects: Array.isArray(o.selectedSubjects)
      ? o.selectedSubjects.filter((s): s is string => typeof s === 'string').slice(0, 60)
      : base.selectedSubjects,
  };
}

const DAY_MS = 86400000;

function dayNumber(dateKey: string): number | null {
  const ms = Date.parse(`${dateKey}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.round(ms / DAY_MS) : null;
}

/**
 * Consecutive-day streak ending today (or yesterday, so the streak is not
 * shown as broken before today's study session). Date keys are YYYY-MM-DD
 * (UTC, matching gamification.getTodayKey). Future dates are ignored.
 */
export function computeStreakFromDateKeys(
  dateKeys: Iterable<string>,
  todayKey: string
): number {
  const today = dayNumber(todayKey);
  if (today === null) return 0;
  const days = new Set<number>();
  for (const key of dateKeys) {
    const n = dayNumber(key);
    if (n !== null && n <= today) days.add(n);
  }
  let cursor = days.has(today) ? today : today - 1;
  if (!days.has(cursor)) return 0;
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

/** Latest activity date key on/before today, or '' when none. */
export function latestDateKey(dateKeys: Iterable<string>, todayKey: string): string {
  let latest = '';
  for (const key of dateKeys) {
    if (key && key <= todayKey && key > latest) latest = key;
  }
  return latest;
}
