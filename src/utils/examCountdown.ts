/* ------------------------------------------------------------------ */
/* Exam Countdown + Revision Plan helpers.                             */
/*                                                                     */
/* Exams themselves live in the existing Study Planner store           */
/* (AppContext `planner.exams`, synced for signed-in users, persisted  */
/* locally for guests) so Dashboard and Planner always agree.          */
/* Revision-milestone check-offs are persisted in localStorage here.   */
/* ------------------------------------------------------------------ */

import { addDaysKey, diffDays, parseDateKey } from './studyTimetable';

export interface ExamLike {
  id: string;
  title: string;
  subject: string;
  examDate: string; // YYYY-MM-DD
}

export type ExamUrgency = 'past' | 'today' | 'critical' | 'soon' | 'near' | 'calm';

export interface RevisionMilestone {
  key: 'd7' | 'd3' | 'd1' | 'd0';
  daysBefore: number;
  date: string; // YYYY-MM-DD the milestone falls on
  label: string;
  detail: string;
}

export const MILESTONE_STORAGE_KEY = 'studymate_exam_milestones_v1';

export function daysUntilExam(examDate: string, todayKey: string): number {
  return diffDays(todayKey, examDate);
}

export function urgencyFor(daysLeft: number): ExamUrgency {
  if (Number.isNaN(daysLeft) || daysLeft < 0) return 'past';
  if (daysLeft === 0) return 'today';
  if (daysLeft <= 3) return 'critical';
  if (daysLeft <= 7) return 'soon';
  if (daysLeft <= 14) return 'near';
  return 'calm';
}

export function daysLeftLabel(daysLeft: number): string {
  if (Number.isNaN(daysLeft)) return 'Date not set';
  if (daysLeft < 0) return daysLeft === -1 ? 'Yesterday' : `${Math.abs(daysLeft)}d ago`;
  if (daysLeft === 0) return 'Exam today!';
  if (daysLeft === 1) return 'Tomorrow!';
  return `${daysLeft} days left`;
}

/** Auto revision plan: 7 / 3 / 1 days before, plus exam-day itself. */
export function milestonesFor(exam: ExamLike): RevisionMilestone[] {
  const subject = exam.subject || exam.title || 'the subject';
  return [
    {
      key: 'd7',
      daysBefore: 7,
      date: addDaysKey(exam.examDate, -7),
      label: '7 days before — full revision',
      detail: `Revise all ${subject} chapters, finish formula / key-points sheet.`,
    },
    {
      key: 'd3',
      daysBefore: 3,
      date: addDaysKey(exam.examDate, -3),
      label: '3 days before — mock test',
      detail: `Write a timed ${subject} mock / previous-year paper and review mistakes.`,
    },
    {
      key: 'd1',
      daysBefore: 1,
      date: addDaysKey(exam.examDate, -1),
      label: '1 day before — light revision',
      detail: 'Only short notes, flashcards and weak spots. Sleep early.',
    },
    {
      key: 'd0',
      daysBefore: 0,
      date: exam.examDate,
      label: 'Exam day',
      detail: 'Quick formula glance in the morning. Stay calm — you prepared for this!',
    },
  ];
}

export function milestoneCheckKey(examId: string, milestoneKey: string): string {
  return `${examId}:${milestoneKey}`;
}

export type MilestoneChecks = Record<string, boolean>;

export function parseMilestoneChecks(raw: string | null): MilestoneChecks {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const out: MilestoneChecks = {};
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (v === true) out[k] = true;
    }
    return out;
  } catch {
    return {};
  }
}

/** Drop check-offs belonging to exams that no longer exist. */
export function pruneMilestoneChecks(
  checks: MilestoneChecks,
  exams: ExamLike[],
): MilestoneChecks {
  const ids = new Set(exams.map((e) => e.id));
  const out: MilestoneChecks = {};
  for (const [k, v] of Object.entries(checks)) {
    if (v && ids.has(k.split(':')[0])) out[k] = true;
  }
  return out;
}

export function sortExams<T extends ExamLike>(exams: T[]): T[] {
  return [...exams].sort((a, b) => a.examDate.localeCompare(b.examDate));
}

/** Soonest exam that is today or in the future (null if none). */
export function nextExam<T extends ExamLike>(exams: T[], todayKey: string): T | null {
  return sortExams(exams).find((e) => daysUntilExam(e.examDate, todayKey) >= 0) ?? null;
}

export function validateExamInput(params: {
  subject: string;
  examDate: string;
}): string | null {
  if (!params.subject.trim()) return 'Enter the exam subject.';
  if (!parseDateKey(params.examDate)) return 'Pick a valid exam date.';
  return null;
}

/** Progress 0..1 of checked milestones for one exam. */
export function milestoneProgress(
  exam: ExamLike,
  checks: MilestoneChecks,
): { done: number; total: number } {
  const milestones = milestonesFor(exam);
  const done = milestones.filter(
    (m) => checks[milestoneCheckKey(exam.id, m.key)],
  ).length;
  return { done, total: milestones.length };
}
