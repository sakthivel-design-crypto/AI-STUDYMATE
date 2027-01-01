/**
 * Pure Spin & Learn wheel logic. The SpinAndLearn component owns animation
 * + localStorage I/O; everything testable (segments, weighted pick, rotation
 * math, 24-hour cooldown, gift collection) lives here.
 *
 * Exactly one spin per 24 hours measured from the last spin *timestamp*
 * (not the calendar day). Winning a segment unlocks its gift in the local
 * collection; duplicates keep counting and convert to bonus XP.
 *
 * AppContext exposes no generic "add XP" action (XP is awarded only by
 * recordQuizCompletion), so wheel rewards are banked locally in
 * SPIN_STATE_KEY and shown on the card — never faked into quiz XP.
 */

export const SPIN_STATE_KEY = 'studymate-spin-learn-v1';
export const SPIN_HISTORY_MAX = 30;
/** One spin, then the next unlocks exactly 24h after that spin. */
export const SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
/** Extra XP banked when a won gift is already in the collection. */
export const DUPLICATE_GIFT_XP = 15;

export type SpinRewardKind = 'xp' | 'badge' | 'streak_freeze' | 'extra_quiz';

export interface SpinSegment {
  id: string;
  kind: SpinRewardKind;
  /** Short label painted on the wheel. */
  label: string;
  /** Full reward name for the result modal. */
  title: string;
  description: string;
  /** XP banked locally (0 for non-XP rewards, except badge/quiz bonuses). */
  xp: number;
  /** Relative probability weight. */
  weight: number;
  /** Wheel slice colours (conic-gradient stops). */
  colorFrom: string;
  colorTo: string;
}

export const SPIN_SEGMENTS: SpinSegment[] = [
  {
    id: 'xp-10', kind: 'xp', label: '+10 XP', title: '10 Bonus XP',
    description: 'A small boost to start the day. Keep the streak alive!',
    xp: 10, weight: 22, colorFrom: '#38bdf8', colorTo: '#2563eb',
  },
  {
    id: 'badge-star', kind: 'badge', label: 'Badge', title: 'Star Scholar Badge',
    description: 'You earned the Star Scholar wheel badge. It is saved to your wheel collection.',
    xp: 5, weight: 8, colorFrom: '#f472b6', colorTo: '#a21caf',
  },
  {
    id: 'xp-25', kind: 'xp', label: '+25 XP', title: '25 Bonus XP',
    description: 'Nice spin! 25 XP banked to your bonus total.',
    xp: 25, weight: 18, colorFrom: '#34d399', colorTo: '#0f766e',
  },
  {
    id: 'streak-freeze', kind: 'streak_freeze', label: 'Freeze', title: 'Streak Freeze',
    description: 'One streak freeze saved. Miss a day and your streak stays protected.',
    xp: 0, weight: 10, colorFrom: '#a5f3fc', colorTo: '#0891b2',
  },
  {
    id: 'xp-50', kind: 'xp', label: '+50 XP', title: '50 Bonus XP',
    description: 'Big win! 50 XP banked to your bonus total.',
    xp: 50, weight: 10, colorFrom: '#fbbf24', colorTo: '#d97706',
  },
  {
    id: 'extra-quiz', kind: 'extra_quiz', label: 'Quiz+', title: 'Extra Quiz Boost',
    description: 'An extra quiz boost is ready — jump into a quiz and earn even more XP.',
    xp: 5, weight: 12, colorFrom: '#c084fc', colorTo: '#7c3aed',
  },
  {
    id: 'xp-15', kind: 'xp', label: '+15 XP', title: '15 Bonus XP',
    description: 'Steady progress. 15 XP banked to your bonus total.',
    xp: 15, weight: 16, colorFrom: '#fb7185', colorTo: '#be123c',
  },
  {
    id: 'xp-100', kind: 'xp', label: '+100 XP', title: 'JACKPOT — 100 Bonus XP',
    description: 'Jackpot! The rarest slice on the wheel. 100 XP banked.',
    xp: 100, weight: 4, colorFrom: '#fde68a', colorTo: '#ea580c',
  },
];


export type SpinGiftKind = 'xp_pack' | 'badge' | 'streak_freeze' | 'avatar_frame' | 'theme' | 'quiz_boost';

export interface SpinGift {
  /** Same id as the wheel segment that unlocks it. */
  id: string;
  name: string;
  kind: SpinGiftKind;
  kindLabel: string;
  description: string;
}

/** Collectible gift unlocked by winning each wheel segment. */
export const SPIN_GIFTS: SpinGift[] = [
  { id: 'xp-10', name: 'Bronze XP Pack', kind: 'xp_pack', kindLabel: 'XP Pack', description: '+10 bonus XP' },
  { id: 'badge-star', name: 'Star Scholar Badge', kind: 'badge', kindLabel: 'Badge', description: 'Star Scholar wheel badge' },
  { id: 'xp-25', name: 'Silver XP Pack', kind: 'xp_pack', kindLabel: 'XP Pack', description: '+25 bonus XP' },
  { id: 'streak-freeze', name: 'Freeze Shield', kind: 'streak_freeze', kindLabel: 'Streak Freeze', description: 'Protects your streak for a missed day' },
  { id: 'xp-50', name: 'Gold XP Pack', kind: 'xp_pack', kindLabel: 'XP Pack', description: '+50 bonus XP' },
  { id: 'extra-quiz', name: 'Panther Theme', kind: 'theme', kindLabel: 'Theme', description: 'Black Panther theme + extra-quiz boost' },
  { id: 'xp-15', name: 'Ruby XP Pack', kind: 'xp_pack', kindLabel: 'XP Pack', description: '+15 bonus XP' },
  { id: 'xp-100', name: 'Crown Avatar Frame', kind: 'avatar_frame', kindLabel: 'Avatar Frame', description: 'Jackpot crown frame + 100 bonus XP' },
];

export function giftForSegment(segmentId: string): SpinGift | undefined {
  return SPIN_GIFTS.find((g) => g.id === segmentId);
}

export interface SpinHistoryEntry {
  dateKey: string;
  segmentId: string;
  title: string;
  xp: number;
}

export interface SpinState {
  /** Epoch ms of the last spin; null if never spun. Drives the 24h cooldown. */
  lastSpinAt: number | null;
  /** Local YYYY-MM-DD of the last spin, '' if never spun (history/display). */
  lastSpinDateKey: string;
  totalBonusXp: number;
  streakFreezes: number;
  extraQuizzes: number;
  badges: string[];
  /** Gift collection: gift/segment id -> times won (>=1 means unlocked). */
  gifts: Record<string, number>;
  history: SpinHistoryEntry[];
}

export const EMPTY_SPIN_STATE: SpinState = {
  lastSpinAt: null,
  lastSpinDateKey: '',
  totalBonusXp: 0,
  streakFreezes: 0,
  extraQuizzes: 0,
  badges: [],
  gifts: {},
  history: [],
};

export function giftCount(state: SpinState, giftId: string): number {
  return Math.max(0, Math.floor(state.gifts[giftId] ?? 0));
}

export function isGiftUnlocked(state: SpinState, giftId: string): boolean {
  return giftCount(state, giftId) > 0;
}

export function unlockedGiftCount(state: SpinState): number {
  return SPIN_GIFTS.filter((g) => isGiftUnlocked(state, g.id)).length;
}

/** Local (not UTC) YYYY-MM-DD, so "once per day" follows the student's day. */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Epoch ms when the next spin unlocks, or null if a spin is available now. */
export function nextSpinAt(state: SpinState, nowMs: number = Date.now()): number | null {
  if (state.lastSpinAt === null || !Number.isFinite(state.lastSpinAt)) return null;
  const unlockAt = state.lastSpinAt + SPIN_COOLDOWN_MS;
  return nowMs >= unlockAt ? null : unlockAt;
}

export function canSpin(state: SpinState, nowMs: number = Date.now()): boolean {
  return nextSpinAt(state, nowMs) === null;
}

/** Milliseconds until the next spin unlocks (0 when available). */
export function msUntilNextSpin(state: SpinState, nowMs: number = Date.now()): number {
  const unlockAt = nextSpinAt(state, nowMs);
  return unlockAt === null ? 0 : Math.max(0, unlockAt - nowMs);
}

/** "HH:MM:SS" live-countdown format (hours can reach 24). */
export function formatCountdownHms(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, Number.isFinite(ms) ? ms : 0) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/** @deprecated Calendar-day rule replaced by the 24h cooldown (canSpin). */
export function canSpinToday(state: SpinState, todayKey: string = localDateKey()): boolean {
  return state.lastSpinDateKey !== todayKey;
}

/** @deprecated Use msUntilNextSpin(state, nowMs). */
export function msUntilTomorrow(now: Date = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}

export function formatMsAsCountdown(ms: number): string {
  const totalMinutes = Math.ceil(Math.max(0, ms) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m`;
  return `${hours}h ${String(minutes).padStart(2, '0')}m`;
}

/**
 * Weighted pick. `randomValue` is in [0, 1) (Math.random); values outside
 * are clamped so a stubbed RNG can never select past the last segment.
 */
export function pickSegmentIndex(
  randomValue: number,
  segments: SpinSegment[] = SPIN_SEGMENTS
): number {
  if (segments.length === 0) return -1;
  const totalWeight = segments.reduce((sum, s) => sum + Math.max(0, s.weight), 0);
  if (totalWeight <= 0) return 0;
  const clamped = Math.min(0.999999, Math.max(0, Number.isFinite(randomValue) ? randomValue : 0));
  let cursor = clamped * totalWeight;
  for (let i = 0; i < segments.length; i += 1) {
    cursor -= Math.max(0, segments[i].weight);
    if (cursor < 0) return i;
  }
  return segments.length - 1;
}

/**
 * Wheel geometry convention: segment i spans clockwise from the top
 * (pointer) over [i*seg, (i+1)*seg) degrees in the un-rotated wheel,
 * matching a CSS conic-gradient starting at 0deg (top, clockwise).
 * Rotating the wheel by R degrees (CSS rotate, clockwise positive)
 * puts the segment whose centre satisfies centre + R ≡ 0 (mod 360)
 * under the pointer.
 */
export function segmentCentreDeg(index: number, segmentCount: number): number {
  const seg = 360 / Math.max(1, segmentCount);
  return index * seg + seg / 2;
}

/** Which segment sits under the top pointer at a given wheel rotation. */
export function segmentIndexAtPointer(rotationDeg: number, segmentCount: number): number {
  const count = Math.max(1, segmentCount);
  const seg = 360 / count;
  const normalized = ((rotationDeg % 360) + 360) % 360;
  // Angle (in un-rotated wheel space) now under the pointer:
  const underPointer = (360 - normalized) % 360;
  return Math.min(count - 1, Math.floor(underPointer / seg));
}

/**
 * Final rotation for a spin that lands `index` under the pointer, always
 * spinning forward at least `fullTurns` whole turns from `currentRotation`.
 * `jitter` in [-0.35, 0.35] of a segment keeps landings off dead-centre.
 */
export function targetRotationForSegment(
  currentRotation: number,
  index: number,
  segmentCount: number,
  fullTurns = 5,
  jitter = 0
): number {
  const seg = 360 / Math.max(1, segmentCount);
  const safeJitter = Math.min(0.35, Math.max(-0.35, Number.isFinite(jitter) ? jitter : 0));
  const desiredMod = ((360 - (segmentCentreDeg(index, segmentCount) + safeJitter * seg)) % 360 + 360) % 360;
  const currentMod = ((currentRotation % 360) + 360) % 360;
  const delta = ((desiredMod - currentMod) % 360 + 360) % 360;
  return currentRotation + Math.max(1, fullTurns) * 360 + delta;
}

/**
 * Apply a won segment (pure; returns a new object). Records the spin
 * timestamp (starting the 24h cooldown), unlocks/counts the segment's
 * gift, and converts a duplicate gift into DUPLICATE_GIFT_XP extra XP.
 * Accepts epoch ms, or a legacy YYYY-MM-DD key (treated as that local day).
 */
export function applySpinResult(
  state: SpinState,
  segment: SpinSegment,
  now: number | string = Date.now()
): SpinState {
  const nowMs =
    typeof now === 'number' && Number.isFinite(now)
      ? now
      : typeof now === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(now)
        ? new Date(`${now}T12:00:00`).getTime()
        : Date.now();
  const todayKey = localDateKey(new Date(nowMs));
  const alreadyOwned = isGiftUnlocked(state, segment.id);
  const badges =
    segment.kind === 'badge' && !state.badges.includes(segment.title)
      ? [...state.badges, segment.title]
      : state.badges;
  return {
    lastSpinAt: nowMs,
    lastSpinDateKey: todayKey,
    totalBonusXp:
      state.totalBonusXp + Math.max(0, segment.xp) + (alreadyOwned ? DUPLICATE_GIFT_XP : 0),
    streakFreezes: state.streakFreezes + (segment.kind === 'streak_freeze' ? 1 : 0),
    extraQuizzes: state.extraQuizzes + (segment.kind === 'extra_quiz' ? 1 : 0),
    badges,
    gifts: { ...state.gifts, [segment.id]: giftCount(state, segment.id) + 1 },
    history: [
      { dateKey: todayKey, segmentId: segment.id, title: segment.title, xp: segment.xp },
      ...state.history,
    ].slice(0, SPIN_HISTORY_MAX),
  };
}

function nonNegativeInt(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Parse persisted state, tolerating corrupt / legacy storage.
 * Legacy states (calendar-day rule) have no timestamp: their last spin is
 * taken as the end of that local day, so the 24h cooldown is never
 * shortened by the migration. Legacy gift counts are rebuilt from history.
 */
export function parseSpinState(raw: string | null): SpinState {
  if (!raw) return { ...EMPTY_SPIN_STATE, gifts: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<SpinState> | null;
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_SPIN_STATE, gifts: {} };
    const lastSpinDateKey =
      typeof parsed.lastSpinDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastSpinDateKey)
        ? parsed.lastSpinDateKey
        : '';
    let lastSpinAt: number | null =
      typeof parsed.lastSpinAt === 'number' && Number.isFinite(parsed.lastSpinAt) && parsed.lastSpinAt > 0
        ? Math.floor(parsed.lastSpinAt)
        : null;
    if (lastSpinAt === null && lastSpinDateKey) {
      const endOfDay = new Date(`${lastSpinDateKey}T23:59:59`).getTime();
      if (Number.isFinite(endOfDay)) lastSpinAt = endOfDay;
    }
    const history: SpinHistoryEntry[] = Array.isArray(parsed.history)
      ? parsed.history
          .filter(
            (h): h is SpinHistoryEntry =>
              Boolean(h) &&
              typeof (h as SpinHistoryEntry).dateKey === 'string' &&
              typeof (h as SpinHistoryEntry).segmentId === 'string' &&
              typeof (h as SpinHistoryEntry).title === 'string'
          )
          .map((h) => ({ ...h, xp: nonNegativeInt(h.xp) }))
          .slice(0, SPIN_HISTORY_MAX)
      : [];
    const validGiftIds = new Set(SPIN_GIFTS.map((g) => g.id));
    const gifts: Record<string, number> = {};
    if (parsed.gifts && typeof parsed.gifts === 'object' && !Array.isArray(parsed.gifts)) {
      for (const [id, count] of Object.entries(parsed.gifts)) {
        const n = nonNegativeInt(count);
        if (validGiftIds.has(id) && n > 0) gifts[id] = n;
      }
    }
    if (Object.keys(gifts).length === 0) {
      for (const entry of history) {
        if (validGiftIds.has(entry.segmentId)) {
          gifts[entry.segmentId] = (gifts[entry.segmentId] ?? 0) + 1;
        }
      }
    }
    return {
      lastSpinAt,
      lastSpinDateKey,
      totalBonusXp: nonNegativeInt(parsed.totalBonusXp),
      streakFreezes: nonNegativeInt(parsed.streakFreezes),
      extraQuizzes: nonNegativeInt(parsed.extraQuizzes),
      badges: Array.isArray(parsed.badges)
        ? parsed.badges.filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
        : [],
      gifts,
      history,
    };
  } catch {
    return { ...EMPTY_SPIN_STATE, gifts: {} };
  }
}
