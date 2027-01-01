import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOCUS_CYCLE_PRESETS,
  FOCUS_PRESETS,
  addFocusSession,
  clampBreakMinutes,
  clampCustomMinutes,
  dateKeyFor,
  focusMinutesOn,
  formatCountdown,
  makeFocusSession,
  makeSavedPreset,
  nextPhase,
  parseFocusLog,
  parseSavedPresets,
  progressFraction,
  removeSavedPreset,
  ringDashOffset,
  totalFocusMinutes,
  upsertSavedPreset,
} from './focusTimer';

test('presets are the classic 25 focus / 5 break pair', () => {
  assert.deepEqual(
    FOCUS_PRESETS.map((p) => [p.minutes, p.kind]),
    [
      [25, 'focus'],
      [5, 'break'],
    ]
  );
});

test('clampCustomMinutes keeps custom durations sane', () => {
  assert.equal(clampCustomMinutes(45), 45);
  assert.equal(clampCustomMinutes(0), 1);
  assert.equal(clampCustomMinutes(-10), 1);
  assert.equal(clampCustomMinutes(999), 180);
  assert.equal(clampCustomMinutes(12.6), 13);
  assert.equal(clampCustomMinutes(Number.NaN), 25);
});

test('formatCountdown renders MM:SS', () => {
  assert.equal(formatCountdown(25 * 60), '25:00');
  assert.equal(formatCountdown(5 * 60 + 7), '05:07');
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(-5), '00:00');
  assert.equal(formatCountdown(90 * 60), '90:00');
});

test('progressFraction and ringDashOffset drive the SVG ring', () => {
  assert.equal(progressFraction(1500, 1500), 0);
  assert.equal(progressFraction(750, 1500), 0.5);
  assert.equal(progressFraction(0, 1500), 1);
  assert.equal(progressFraction(10, 0), 0);
  assert.equal(ringDashOffset(0, 100), 100);
  assert.equal(ringDashOffset(0.5, 100), 50);
  assert.equal(ringDashOffset(1, 100), 0);
  assert.equal(ringDashOffset(2, 100), 0);
});

test('session log parsing tolerates corrupt storage', () => {
  assert.deepEqual(parseFocusLog(null), []);
  assert.deepEqual(parseFocusLog('not json'), []);
  assert.deepEqual(parseFocusLog('{"a":1}'), []);
  const good = makeFocusSession(25, 'focus', new Date(2026, 11, 31, 10, 0, 0));
  const parsed = parseFocusLog(JSON.stringify([good, { bogus: true }, null]));
  assert.deepEqual(parsed, [good]);
});

test('totals count focus minutes only, per day and overall', () => {
  const day1 = new Date(2026, 11, 30, 9, 0, 0);
  const day2 = new Date(2026, 11, 31, 9, 0, 0);
  let log = addFocusSession([], makeFocusSession(25, 'focus', day1));
  log = addFocusSession(log, makeFocusSession(5, 'break', day1));
  log = addFocusSession(log, makeFocusSession(25, 'focus', day2));
  log = addFocusSession(log, makeFocusSession(10, 'focus', day2));
  assert.equal(totalFocusMinutes(log), 60);
  assert.equal(focusMinutesOn(log, dateKeyFor(day1)), 25);
  assert.equal(focusMinutesOn(log, dateKeyFor(day2)), 35);
  assert.equal(focusMinutesOn(log, '2026-01-01'), 0);
  assert.equal(dateKeyFor(day2), '2026-12-31');
});

test('addFocusSession caps the stored log length', () => {
  let log = addFocusSession([], makeFocusSession(25, 'focus'), 3);
  log = addFocusSession(log, makeFocusSession(25, 'focus'), 3);
  log = addFocusSession(log, makeFocusSession(25, 'focus'), 3);
  log = addFocusSession(log, makeFocusSession(5, 'break'), 3);
  assert.equal(log.length, 3);
  assert.equal(log[log.length - 1].kind, 'break');
});

test('built-in cycles keep Classic 25/5 default plus Deep and Sprint', () => {
  assert.deepEqual(
    FOCUS_CYCLE_PRESETS.map((p) => [p.focusMinutes, p.breakMinutes]),
    [[25, 5], [50, 10], [15, 3]]
  );
  assert.equal(nextPhase('focus'), 'break');
  assert.equal(nextPhase('break'), 'focus');
  assert.equal(clampBreakMinutes(10), 10);
  assert.equal(clampBreakMinutes(0), 1);
  assert.equal(clampBreakMinutes(999), 60);
  assert.equal(clampBreakMinutes(Number.NaN), 5);
});

test('saved presets: create, edit via upsert, remove, persist round-trip', () => {
  const exam = makeSavedPreset('  Exam   Sprint ', 40, 8, 'p1');
  assert.equal(exam.name, 'Exam Sprint');
  assert.deepEqual([exam.focusMinutes, exam.breakMinutes], [40, 8]);

  let presets = upsertSavedPreset([], exam);
  presets = upsertSavedPreset(presets, makeSavedPreset('Light', 20, 4, 'p2'));
  assert.equal(presets.length, 2);

  // Edit: same id replaces in place, minutes clamped, blank name auto-named.
  presets = upsertSavedPreset(presets, makeSavedPreset('', 999, 0, 'p1'));
  assert.equal(presets.length, 2);
  assert.deepEqual(
    [presets[0].name, presets[0].focusMinutes, presets[0].breakMinutes],
    ['My 180/1', 180, 1]
  );

  const roundTripped = parseSavedPresets(JSON.stringify(presets));
  assert.deepEqual(roundTripped, presets);

  presets = removeSavedPreset(presets, 'p1');
  assert.deepEqual(presets.map((p) => p.id), ['p2']);
  assert.deepEqual(removeSavedPreset(presets, 'missing'), presets);
});

test('parseSavedPresets tolerates corrupt storage, dedupes and clamps', () => {
  assert.deepEqual(parseSavedPresets(null), []);
  assert.deepEqual(parseSavedPresets('not json'), []);
  assert.deepEqual(parseSavedPresets('{"a":1}'), []);
  const parsed = parseSavedPresets(
    JSON.stringify([
      { id: 'a', name: 'A', focusMinutes: 500, breakMinutes: -3 },
      { id: 'a', name: 'dup', focusMinutes: 25, breakMinutes: 5 },
      { id: '', name: 'no id', focusMinutes: 25, breakMinutes: 5 },
      { bogus: true },
      null,
    ])
  );
  assert.equal(parsed.length, 1);
  assert.deepEqual([parsed[0].focusMinutes, parsed[0].breakMinutes], [180, 1]);
});
