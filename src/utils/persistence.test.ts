import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStreakFromDateKeys,
  defaultGuestProfile,
  latestDateKey,
  mergeById,
  mergeDailyRecords,
  mergePlanner,
  parseGuestProfile,
  parseVersioned,
  wrapVersioned,
  writeWithQuotaFallback,
  type KeyValueStorage,
} from './persistence';
import { parseFocusTimerState } from './focusTimer';

function fakeStorage(capacity: number): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      if (v.length > capacity) {
        const err = new Error('quota') as Error & { name: string };
        err.name = 'QuotaExceededError';
        throw err;
      }
      data.set(k, v);
    },
    removeItem: (k) => void data.delete(k),
  };
}

test('parseVersioned accepts legacy unversioned payloads and rejects junk', () => {
  assert.equal(parseVersioned(null), null);
  assert.equal(parseVersioned('not json'), null);
  assert.equal(parseVersioned('[1,2]'), null);
  const legacy = parseVersioned(JSON.stringify({ documents: [], theme: 'light' }));
  assert.equal(legacy?.version, 1);
  assert.equal(legacy?.data.theme, 'light');
  const current = parseVersioned(JSON.stringify(wrapVersioned({ theme: 'dark' }, '2026-01-01T00:00:00Z')));
  assert.equal(current?.version, 2);
  assert.equal(current?.data.savedAt, '2026-01-01T00:00:00Z');
});

test('writeWithQuotaFallback degrades to smaller tiers instead of dropping all', () => {
  const storage = fakeStorage(60);
  const tier = writeWithQuotaFallback(storage, 'k', [
    () => ({ blob: 'x'.repeat(500) }),
    () => ({ blob: 'x'.repeat(100) }),
    () => ({ theme: 'dark' }),
  ]);
  assert.equal(tier, 2);
  assert.deepEqual(JSON.parse(storage.data.get('k')!), { theme: 'dark' });

  const full = fakeStorage(0);
  assert.equal(writeWithQuotaFallback(full, 'k', [() => ({ a: 1 })]), -1);
  assert.equal(writeWithQuotaFallback(null, 'k', [() => ({ a: 1 })]), -1);
});

test('mergeById unions guest + cloud, newer wins, ties keep remote', () => {
  const remote = [
    { id: 'a', updatedAt: '2026-01-02T00:00:00Z', v: 'remote-a' },
    { id: 'b', updatedAt: '2026-01-01T00:00:00Z', v: 'remote-b' },
  ];
  const local = [
    { id: 'a', updatedAt: '2026-01-01T00:00:00Z', v: 'stale-local-a' },
    { id: 'b', updatedAt: '2026-01-03T00:00:00Z', v: 'newer-local-b' },
    { id: 'c', updatedAt: '2026-01-01T00:00:00Z', v: 'guest-only-c' },
  ];
  const { merged, localOnly } = mergeById(remote, local);
  assert.equal(merged.length, 3);
  assert.equal(merged.find((i) => i.id === 'a')?.v, 'remote-a');
  assert.equal(merged.find((i) => i.id === 'b')?.v, 'newer-local-b');
  assert.deepEqual(localOnly.map((i) => i.id), ['c']);

  const tie = mergeById(
    [{ id: 'x', updatedAt: '2026-01-01T00:00:00Z', v: 'cloud-full' }],
    [{ id: 'x', updatedAt: '2026-01-01T00:00:00Z', v: 'local-truncated' }]
  );
  assert.equal(tie.merged[0].v, 'cloud-full');
});

test('mergeDailyRecords unions by dateKey', () => {
  const { merged, localOnly } = mergeDailyRecords(
    [{ dateKey: '2026-01-01', createdAt: '2026-01-01T10:00:00Z' }],
    [
      { dateKey: '2026-01-01', createdAt: '2026-01-01T09:00:00Z' },
      { dateKey: '2026-01-02', createdAt: '2026-01-02T09:00:00Z' },
    ]
  );
  assert.equal(merged.length, 2);
  assert.deepEqual(localOnly.map((d) => d.dateKey), ['2026-01-02']);
});

test('mergePlanner keeps guest exams/schedule/goals when cloud planner exists', () => {
  const remote = {
    schedule: [{ id: 's1' }], goals: [], exams: [{ id: 'e1' }],
    updatedAt: '2026-01-02T00:00:00Z',
  };
  const local = {
    schedule: [{ id: 's2' }], goals: [{ id: 'g1' }], exams: [{ id: 'e2' }],
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const { merged, changed } = mergePlanner(remote, local);
  assert.equal(changed, true);
  assert.deepEqual(merged.exams.map((e) => e.id).sort(), ['e1', 'e2']);
  assert.deepEqual(merged.schedule.map((s) => s.id).sort(), ['s1', 's2']);
  assert.deepEqual(merged.goals.map((g) => g.id), ['g1']);
});

test('parseGuestProfile migrates missing/invalid legacy data to defaults', () => {
  assert.deepEqual(parseGuestProfile(undefined), defaultGuestProfile());
  const parsed = parseGuestProfile({
    displayName: 'Vel', dailyGoalMinutes: 9999, notificationsEnabled: false,
    selectedSubjects: ['physics', 42],
  });
  assert.equal(parsed.displayName, 'Vel');
  assert.equal(parsed.dailyGoalMinutes, 480);
  assert.equal(parsed.notificationsEnabled, false);
  assert.deepEqual(parsed.selectedSubjects, ['physics']);
});

test('computeStreakFromDateKeys counts consecutive days ending today/yesterday', () => {
  const today = '2026-01-10';
  assert.equal(computeStreakFromDateKeys([], today), 0);
  assert.equal(computeStreakFromDateKeys(['2026-01-10'], today), 1);
  assert.equal(
    computeStreakFromDateKeys(['2026-01-08', '2026-01-09', '2026-01-10'], today), 3);
  // Not yet studied today: streak from yesterday still counts.
  assert.equal(computeStreakFromDateKeys(['2026-01-08', '2026-01-09'], today), 2);
  // Gap breaks it; future dates ignored.
  assert.equal(computeStreakFromDateKeys(['2026-01-05', '2026-01-09'], today), 1);
  assert.equal(computeStreakFromDateKeys(['2026-01-12'], today), 0);
  assert.equal(latestDateKey(['2026-01-03', '2026-01-09', '2026-02-01'], today), '2026-01-09');
});

test('parseFocusTimerState restores running, paused and expired timers', () => {
  const now = 1_700_000_000_000;
  const running = parseFocusTimerState(JSON.stringify({
    kind: 'focus', focusMinutes: 25, breakMinutes: 5,
    endAt: now + 10 * 60 * 1000, remainingSeconds: 1500, running: true,
  }), now);
  assert.equal(running?.running, true);
  assert.equal(running?.remainingSeconds, 600);
  assert.equal(running?.expired, false);

  const expired = parseFocusTimerState(JSON.stringify({
    kind: 'focus', focusMinutes: 25, breakMinutes: 5,
    endAt: now - 1000, remainingSeconds: 1500, running: true,
  }), now);
  assert.equal(expired?.expired, true);
  assert.equal(expired?.running, false);

  const paused = parseFocusTimerState(JSON.stringify({
    kind: 'break', focusMinutes: 50, breakMinutes: 10,
    endAt: null, remainingSeconds: 123, running: false,
  }), now);
  assert.equal(paused?.kind, 'break');
  assert.equal(paused?.remainingSeconds, 123);
  assert.equal(parseFocusTimerState('junk', now), null);
  assert.equal(parseFocusTimerState(null, now), null);
});
