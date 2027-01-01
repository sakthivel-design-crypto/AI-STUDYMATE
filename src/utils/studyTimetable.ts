/* ------------------------------------------------------------------ */
/* AI Study Timetable — local scheduler (strong offline fallback).     */
/*                                                                     */
/* The timetable itself is always built locally so it is instant,      */
/* deterministic and works offline: sessions are weighted by subject   */
/* strength (weak subjects get ~3x a strong one), the last stretch     */
/* before the exam becomes revision, the final two days are mocks +   */
/* light revision, Sundays are light, and breaks sit between blocks.  */
/* The AI layer (component) only adds personalised tips on top.        */
/* ------------------------------------------------------------------ */

export type SubjectLevel = 'weak' | 'normal' | 'strong';

export interface TimetableSubject {
  name: string;
  level: SubjectLevel;
}

export type TimetablePhase = 'learn' | 'revise' | 'final';
export type BlockKind = 'study' | 'revision' | 'mock' | 'break' | 'light';

export interface TimetableBlock {
  subject: string;
  kind: BlockKind;
  minutes: number;
  focus: string;
}

export interface TimetableDay {
  date: string; // YYYY-MM-DD
  weekday: string; // Mon, Tue, ...
  phase: TimetablePhase;
  /** Study minutes only (breaks excluded). */
  totalMinutes: number;
  blocks: TimetableBlock[];
}

export interface StudyTimetable {
  subjects: TimetableSubject[];
  startDate: string;
  examDate: string;
  dailyHours: number;
  days: TimetableDay[];
  createdAt: string;
  /** 'ai' when Black Panther tips were added on top of the local plan. */
  source: 'local' | 'ai';
  aiTips?: string;
}

export const TIMETABLE_STORAGE_KEY = 'studymate_study_timetable_v1';
export const MAX_TIMETABLE_DAYS = 120;
export const MAX_TIMETABLE_SUBJECTS = 10;

const LEVEL_WEIGHT: Record<SubjectLevel, number> = { weak: 3, normal: 2, strong: 1 };
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const LEARN_FOCUS = [
  'Learn new topics + make short notes',
  'Worked examples + guided practice',
  'Problem solving (timed)',
  'Recall check: teach it back without notes',
];
const REVISE_FOCUS = [
  'Revision + formula / key-points sheet',
  'Previous-year & model questions',
  'Flashcards + weak-spot repair',
  'Mixed practice test (timed)',
];

/** Local YYYY-MM-DD for a Date (no UTC shift). */
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function addDaysKey(key: string, days: number): string {
  const d = parseDateKey(key);
  if (!d) return key;
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/** Whole days from a to b (b - a), using local calendar days. */
export function diffDays(a: string, b: string): number {
  const da = parseDateKey(a);
  const db = parseDateKey(b);
  if (!da || !db) return Number.NaN;
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

/**
 * Parse "Maths (weak), Physics: strong, English - weak, Chemistry".
 * Also accepts a leading marker: "weak Maths". Unknown markers are
 * ignored and the subject defaults to 'normal'. Dedupes by name.
 */
export function parseSubjectsInput(text: string): TimetableSubject[] {
  const out: TimetableSubject[] = [];
  const seen = new Set<string>();
  for (const rawPart of text.split(/[,\n;]+/)) {
    let part = rawPart.trim();
    if (!part) continue;
    let level: SubjectLevel = 'normal';
    const marker = /\b(weak|strong|normal|hard|easy|difficult)\b/i.exec(part);
    if (marker) {
      const word = marker[1].toLowerCase();
      level = word === 'weak' || word === 'hard' || word === 'difficult'
        ? 'weak'
        : word === 'strong' || word === 'easy'
          ? 'strong'
          : 'normal';
      part = part
        .replace(marker[0], ' ')
        .replace(/[()[\]:\-–—]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
    const name = part.replace(/\s+/g, ' ').trim();
    if (!name || name.length > 60) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, level });
    if (out.length >= MAX_TIMETABLE_SUBJECTS) break;
  }
  return out;
}

export function validateTimetableInput(params: {
  subjects: TimetableSubject[];
  startDate: string;
  examDate: string;
  dailyHours: number;
}): string | null {
  if (params.subjects.length === 0) {
    return 'Add at least one subject, e.g. "Maths (weak), Physics, English (strong)".';
  }
  if (!parseDateKey(params.startDate)) return 'Pick a valid start date.';
  if (!parseDateKey(params.examDate)) return 'Pick a valid exam date.';
  const span = diffDays(params.startDate, params.examDate);
  if (span < 0) return 'Exam date must be on or after the start date.';
  if (span > MAX_TIMETABLE_DAYS) {
    return `That is ${span} days — please start within ${MAX_TIMETABLE_DAYS} days of the exam so the plan stays focused.`;
  }
  if (!Number.isFinite(params.dailyHours) || params.dailyHours < 0.5 || params.dailyHours > 12) {
    return 'Daily study hours must be between 0.5 and 12.';
  }
  return null;
}

function phaseFor(daysToExam: number, totalDays: number): TimetablePhase {
  if (daysToExam <= 2) return 'final';
  const reviseWindow = totalDays >= 7 ? Math.max(2, Math.ceil(totalDays * 0.25)) : 0;
  if (reviseWindow > 0 && daysToExam <= reviseWindow + 2) return 'revise';
  return 'learn';
}

/**
 * Smooth weighted round-robin across the whole plan: a running deficit
 * per subject guarantees weak subjects really do get ~3x the sessions
 * of strong ones over time, even when a single day has few blocks.
 */
function pickSubjectsForDay(
  subjects: TimetableSubject[],
  sessions: number,
  deficit: Map<string, number>,
): TimetableSubject[] {
  const totalWeight = subjects.reduce((s, x) => s + LEVEL_WEIGHT[x.level], 0);
  const picked: TimetableSubject[] = [];
  for (let i = 0; i < sessions; i += 1) {
    let best: TimetableSubject | null = null;
    let bestScore = -Infinity;
    for (const s of subjects) {
      // Soft penalty (not a ban) for repeating the previous subject, so
      // variety is preferred but a weak subject can still dominate a day.
      const repeatPenalty =
        subjects.length > 1 && picked[picked.length - 1]?.name === s.name ? 0.35 : 0;
      const score =
        (deficit.get(s.name) ?? 0) + LEVEL_WEIGHT[s.level] / totalWeight - repeatPenalty;
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    const chosen = best ?? subjects[0];
    for (const s of subjects) {
      deficit.set(
        s.name,
        (deficit.get(s.name) ?? 0) + LEVEL_WEIGHT[s.level] / totalWeight - (s === chosen ? 1 : 0),
      );
    }
    picked.push(chosen);
  }
  return picked;
}

export function buildTimetable(params: {
  subjects: TimetableSubject[];
  startDate: string;
  examDate: string;
  dailyHours: number;
  now?: Date;
}): StudyTimetable {
  const subjects = params.subjects.slice(0, MAX_TIMETABLE_SUBJECTS);
  const dailyMinutes = Math.round(
    Math.min(12, Math.max(0.5, params.dailyHours)) * 60,
  );
  const span = Math.max(0, diffDays(params.startDate, params.examDate));
  // Study days run start..day-before-exam; exam day itself is a light
  // morning revision. If start == exam, that single day is the plan.
  const studyDayCount = span === 0 ? 1 : span;
  const deficit = new Map<string, number>();
  const focusCursor = new Map<string, number>();
  const days: TimetableDay[] = [];

  for (let offset = 0; offset < studyDayCount; offset += 1) {
    const date = addDaysKey(params.startDate, offset);
    const parsed = parseDateKey(date) as Date;
    const weekday = WEEKDAYS[parsed.getDay()];
    const isSunday = parsed.getDay() === 0;
    const daysToExam = span - offset; // exam day = 0 when span==0
    const phase = phaseFor(daysToExam, studyDayCount);

    let minutesToday = dailyMinutes;
    if (isSunday && phase === 'learn') minutesToday = Math.round(dailyMinutes * 0.5);
    if (daysToExam === 0) minutesToday = Math.min(60, dailyMinutes); // exam morning
    if (phase === 'final' && daysToExam === 1) {
      minutesToday = Math.round(dailyMinutes * 0.75); // day before: lighter
    }
    minutesToday = Math.max(30, minutesToday);

    const sessions = Math.min(8, Math.max(1, Math.round(minutesToday / 50)));
    const perSession = Math.max(20, Math.round(minutesToday / sessions / 5) * 5);
    const chosen = pickSubjectsForDay(subjects, sessions, deficit);

    const blocks: TimetableBlock[] = [];
    chosen.forEach((subject, idx) => {
      if (idx > 0) {
        blocks.push({ subject: 'Break', kind: 'break', minutes: 10, focus: 'Stretch, water, look away from the screen' });
      }
      const cursor = focusCursor.get(subject.name) ?? 0;
      focusCursor.set(subject.name, cursor + 1);
      let kind: BlockKind = 'study';
      let focus: string;
      if (daysToExam === 0) {
        kind = 'light';
        focus = 'Light revision only — key formulas & definitions. Stay calm!';
      } else if (phase === 'final' && idx === 0) {
        kind = 'mock';
        focus = 'Full mock test under exam timing, then review mistakes';
      } else if (phase === 'final' || phase === 'revise') {
        kind = 'revision';
        focus = REVISE_FOCUS[cursor % REVISE_FOCUS.length];
      } else if (isSunday) {
        kind = 'light';
        focus = 'Light day: flashcards, recap notes, plan the week';
      } else {
        focus = LEARN_FOCUS[cursor % LEARN_FOCUS.length];
        if (subject.level === 'weak') focus += ' (extra care — weak subject)';
      }
      blocks.push({ subject: subject.name, kind, minutes: perSession, focus });
    });

    days.push({
      date,
      weekday,
      phase,
      totalMinutes: blocks.filter((b) => b.kind !== 'break').reduce((s, b) => s + b.minutes, 0),
      blocks,
    });
  }

  return {
    subjects,
    startDate: params.startDate,
    examDate: params.examDate,
    dailyHours: params.dailyHours,
    days,
    createdAt: (params.now ?? new Date()).toISOString(),
    source: 'local',
  };
}

export function timetableToText(tt: StudyTimetable): string {
  const lines: string[] = [
    'AI StudyMate — Study Timetable',
    `Subjects: ${tt.subjects.map((s) => `${s.name} (${s.level})`).join(', ')}`,
    `From ${tt.startDate} to exam on ${tt.examDate} · ${tt.dailyHours}h/day`,
    '',
  ];
  for (const day of tt.days) {
    lines.push(`${day.weekday} ${day.date} — ${day.phase} · ${day.totalMinutes} min`);
    for (const b of day.blocks) {
      lines.push(`  ${b.minutes}m  ${b.subject}: ${b.focus}`);
    }
    lines.push('');
  }
  if (tt.aiTips) lines.push('Black Panther tips:', tt.aiTips, '');
  return lines.join('\n');
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function timetableToCsv(tt: StudyTimetable): string {
  const rows = ['Date,Weekday,Phase,Subject,Type,Minutes,Focus'];
  for (const day of tt.days) {
    for (const b of day.blocks) {
      rows.push(
        [day.date, day.weekday, day.phase, b.subject, b.kind, b.minutes, b.focus]
          .map(csvCell)
          .join(','),
      );
    }
  }
  return rows.join('\n');
}

/** Parse a stored timetable; returns null for anything malformed. */
export function parseStoredTimetable(raw: string | null): StudyTimetable | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<StudyTimetable>;
    if (
      !Array.isArray(data.subjects) || data.subjects.length === 0 ||
      !Array.isArray(data.days) || data.days.length === 0 ||
      typeof data.startDate !== 'string' || typeof data.examDate !== 'string' ||
      typeof data.dailyHours !== 'number'
    ) {
      return null;
    }
    return {
      subjects: data.subjects.filter(
        (s): s is TimetableSubject =>
          Boolean(s) && typeof s.name === 'string' &&
          (s.level === 'weak' || s.level === 'normal' || s.level === 'strong'),
      ),
      startDate: data.startDate,
      examDate: data.examDate,
      dailyHours: data.dailyHours,
      days: data.days,
      createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date(0).toISOString(),
      source: data.source === 'ai' ? 'ai' : 'local',
      aiTips: typeof data.aiTips === 'string' ? data.aiTips : undefined,
    };
  } catch {
    return null;
  }
}
