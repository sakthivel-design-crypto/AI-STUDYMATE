import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimetable,
  parseStoredTimetable,
  parseSubjectsInput,
  timetableToCsv,
  timetableToText,
  validateTimetableInput,
} from './studyTimetable';

test('parseSubjectsInput reads weak/strong markers in common formats', () => {
  const subjects = parseSubjectsInput('Maths (weak), Physics: strong, English - weak, Chemistry, weak Biology');
  assert.deepEqual(subjects, [
    { name: 'Maths', level: 'weak' },
    { name: 'Physics', level: 'strong' },
    { name: 'English', level: 'weak' },
    { name: 'Chemistry', level: 'normal' },
    { name: 'Biology', level: 'weak' },
  ]);
  // dedupe + empty input
  assert.equal(parseSubjectsInput('Maths, maths, ').length, 1);
  assert.deepEqual(parseSubjectsInput('  '), []);
});

test('validateTimetableInput rejects bad input with a message', () => {
  const base = { subjects: [{ name: 'Maths', level: 'weak' as const }], startDate: '2027-01-01', examDate: '2027-01-21', dailyHours: 3 };
  assert.equal(validateTimetableInput(base), null);
  assert.ok(validateTimetableInput({ ...base, subjects: [] }));
  assert.ok(validateTimetableInput({ ...base, examDate: '2026-12-01' }));
  assert.ok(validateTimetableInput({ ...base, dailyHours: 20 }));
  assert.ok(validateTimetableInput({ ...base, examDate: '2027-12-31' }));
});

test('buildTimetable weights weak subjects, adds breaks, revision and final mock', () => {
  // 2027-01-04 is a Monday; exam 2027-01-25 (21 study days)
  const tt = buildTimetable({
    subjects: [
      { name: 'Maths', level: 'weak' },
      { name: 'English', level: 'strong' },
    ],
    startDate: '2027-01-04',
    examDate: '2027-01-25',
    dailyHours: 3,
  });
  assert.equal(tt.days.length, 21);
  assert.equal(tt.days[0].date, '2027-01-04');
  assert.equal(tt.days[20].date, '2027-01-24');

  const minutes = (name: string) =>
    tt.days.flatMap((d) => d.blocks).filter((b) => b.subject === name).reduce((s, b) => s + b.minutes, 0);
  assert.ok(minutes('Maths') > minutes('English') * 1.8, `weak should dominate: ${minutes('Maths')} vs ${minutes('English')}`);

  // breaks between blocks, not counted in totalMinutes
  const day = tt.days[0];
  assert.ok(day.blocks.some((b) => b.kind === 'break'));
  assert.equal(day.totalMinutes, day.blocks.filter((b) => b.kind !== 'break').reduce((s, b) => s + b.minutes, 0));
  assert.ok(day.totalMinutes >= 150 && day.totalMinutes <= 210);

  // phases: learn early, revise later, final last two days with a mock
  assert.equal(tt.days[0].phase, 'learn');
  assert.ok(tt.days.some((d) => d.phase === 'revise'));
  assert.equal(tt.days[20].phase, 'final');
  assert.ok(tt.days[20].blocks.some((b) => b.kind === 'mock'));
  assert.ok(tt.days[19].blocks.some((b) => b.kind === 'mock'));
});

test('Sundays are light during the learn phase', () => {
  const tt = buildTimetable({
    subjects: [{ name: 'Physics', level: 'normal' }],
    startDate: '2027-01-04', // Monday
    examDate: '2027-02-15',
    dailyHours: 4,
  });
  const sunday = tt.days.find((d) => d.weekday === 'Sun' && d.phase === 'learn');
  const monday = tt.days.find((d) => d.weekday === 'Mon' && d.phase === 'learn');
  assert.ok(sunday && monday);
  assert.ok(sunday.totalMinutes < monday.totalMinutes);
  assert.ok(sunday.blocks.filter((b) => b.kind !== 'break').every((b) => b.kind === 'light'));
});

test('exam tomorrow / exam today still produce a usable plan', () => {
  const tomorrow = buildTimetable({
    subjects: [{ name: 'Maths', level: 'weak' }],
    startDate: '2027-01-04',
    examDate: '2027-01-05',
    dailyHours: 2,
  });
  assert.equal(tomorrow.days.length, 1);
  assert.equal(tomorrow.days[0].phase, 'final');

  const today = buildTimetable({
    subjects: [{ name: 'Maths', level: 'weak' }],
    startDate: '2027-01-04',
    examDate: '2027-01-04',
    dailyHours: 2,
  });
  assert.equal(today.days.length, 1);
  assert.ok(today.days[0].blocks.every((b) => b.kind === 'light' || b.kind === 'break'));
  assert.ok(today.days[0].totalMinutes <= 60);
});

test('text/CSV export and storage round-trip', () => {
  const tt = buildTimetable({
    subjects: [{ name: 'Maths, Advanced', level: 'weak' }],
    startDate: '2027-01-04',
    examDate: '2027-01-11',
    dailyHours: 2,
  });
  assert.match(timetableToText(tt), /Study Timetable/);
  const csv = timetableToCsv(tt);
  assert.ok(csv.startsWith('Date,Weekday,Phase,Subject,Type,Minutes,Focus'));
  assert.ok(csv.includes('"Maths, Advanced"')); // comma cell quoted

  const restored = parseStoredTimetable(JSON.stringify(tt));
  assert.equal(restored?.days.length, tt.days.length);
  assert.equal(parseStoredTimetable('not json'), null);
  assert.equal(parseStoredTimetable(null), null);
  assert.equal(parseStoredTimetable('{"days":[]}'), null);
});
