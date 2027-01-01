import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DUPLICATE_GIFT_XP,
  EMPTY_SPIN_STATE,
  SPIN_COOLDOWN_MS,
  SPIN_GIFTS,
  SPIN_SEGMENTS,
  applySpinResult,
  canSpin,
  formatCountdownHms,
  formatMsAsCountdown,
  giftCount,
  isGiftUnlocked,
  localDateKey,
  msUntilNextSpin,
  msUntilTomorrow,
  nextSpinAt,
  parseSpinState,
  pickSegmentIndex,
  segmentIndexAtPointer,
  targetRotationForSegment,
  unlockedGiftCount,
} from './spinLearn';

test('wheel has 8 segments covering xp, badge, freeze and extra quiz', () => {
  assert.equal(SPIN_SEGMENTS.length, 8);
  const kinds = new Set(SPIN_SEGMENTS.map((s) => s.kind));
  assert.deepEqual([...kinds].sort(), ['badge', 'extra_quiz', 'streak_freeze', 'xp']);
  assert.ok(SPIN_SEGMENTS.every((s) => s.weight > 0 && s.label && s.title));
  const jackpot = SPIN_SEGMENTS.reduce((a, b) => (b.xp > a.xp ? b : a));
  assert.equal(jackpot.xp, 100);
  assert.ok(SPIN_SEGMENTS.every((s) => s.id === jackpot.id || s.weight > jackpot.weight));
});

test('localDateKey uses local calendar day, zero-padded', () => {
  assert.equal(localDateKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(localDateKey(new Date(2026, 11, 31, 0, 1)), '2026-12-31');
});

test('24h cooldown from last spin timestamp, not calendar day', () => {
  // Spin at 23:00 on Dec 31: midnight does NOT unlock; 23:00 next day does.
  const spunAt = new Date(2026, 11, 31, 23, 0, 0).getTime();
  const state = { ...EMPTY_SPIN_STATE, gifts: {}, lastSpinAt: spunAt };
  assert.equal(canSpin(state, spunAt), false);
  assert.equal(canSpin(state, new Date(2027, 0, 1, 0, 0, 1).getTime()), false);
  assert.equal(canSpin(state, spunAt + SPIN_COOLDOWN_MS - 1), false);
  assert.equal(canSpin(state, spunAt + SPIN_COOLDOWN_MS), true);
  assert.equal(nextSpinAt(state, spunAt), spunAt + SPIN_COOLDOWN_MS);
  assert.equal(nextSpinAt(state, spunAt + SPIN_COOLDOWN_MS), null);
  assert.equal(msUntilNextSpin(state, spunAt + 3600_000), SPIN_COOLDOWN_MS - 3600_000);
  assert.equal(msUntilNextSpin(state, spunAt + SPIN_COOLDOWN_MS), 0);
  assert.equal(canSpin(EMPTY_SPIN_STATE, spunAt), true);
});

test('formatCountdownHms renders hh:mm:ss', () => {
  assert.equal(formatCountdownHms(SPIN_COOLDOWN_MS), '24:00:00');
  assert.equal(formatCountdownHms(90 * 60 * 1000 + 5000), '01:30:05');
  assert.equal(formatCountdownHms(59 * 1000), '00:00:59');
  assert.equal(formatCountdownHms(0), '00:00:00');
  assert.equal(formatCountdownHms(-5), '00:00:00');
});

test('msUntilTomorrow + countdown formatting', () => {
  const at = new Date(2026, 11, 31, 22, 30, 0);
  assert.equal(msUntilTomorrow(at), 90 * 60 * 1000);
  assert.equal(formatMsAsCountdown(90 * 60 * 1000), '1h 30m');
  assert.equal(formatMsAsCountdown(45 * 60 * 1000), '45m');
  assert.equal(formatMsAsCountdown(0), '0m');
});

test('weighted pick respects weights and clamps the RNG', () => {
  assert.equal(pickSegmentIndex(0), 0);
  assert.equal(pickSegmentIndex(0.999999), SPIN_SEGMENTS.length - 1);
  assert.equal(pickSegmentIndex(1), SPIN_SEGMENTS.length - 1);
  assert.equal(pickSegmentIndex(-5), 0);
  assert.equal(pickSegmentIndex(Number.NaN), 0);
  // First segment weight 22 of 100 total: 0.21 lands in it, 0.23 in the next.
  assert.equal(pickSegmentIndex(0.21), 0);
  assert.equal(pickSegmentIndex(0.23), 1);
});

test('target rotation lands the chosen segment under the pointer', () => {
  for (let index = 0; index < SPIN_SEGMENTS.length; index += 1) {
    for (const jitter of [-0.3, 0, 0.3]) {
      const rotation = targetRotationForSegment(1234, index, SPIN_SEGMENTS.length, 6, jitter);
      assert.ok(rotation > 1234 + 5 * 360, 'spins forward several turns');
      assert.equal(segmentIndexAtPointer(rotation, SPIN_SEGMENTS.length), index);
    }
  }
  // From a fresh wheel and from a huge accumulated rotation alike.
  assert.equal(segmentIndexAtPointer(targetRotationForSegment(0, 4, 8), 8), 4);
  assert.equal(segmentIndexAtPointer(targetRotationForSegment(98765, 7, 8), 8), 7);
  assert.equal(segmentIndexAtPointer(0, 8), 0);
});

test('applySpinResult banks rewards, records timestamp, unlocks gifts', () => {
  const xpSeg = SPIN_SEGMENTS.find((s) => s.id === 'xp-50')!;
  const spunAt = new Date(2026, 11, 31, 10, 30, 0).getTime();
  const after = applySpinResult(EMPTY_SPIN_STATE, xpSeg, spunAt);
  assert.equal(after.totalBonusXp, 50);
  assert.equal(after.lastSpinAt, spunAt);
  assert.equal(after.lastSpinDateKey, '2026-12-31');
  assert.equal(after.history.length, 1);
  assert.equal(canSpin(after, spunAt + 1000), false);
  assert.equal(isGiftUnlocked(after, 'xp-50'), true);
  assert.equal(giftCount(after, 'xp-50'), 1);
  assert.equal(unlockedGiftCount(after), 1);

  const freeze = SPIN_SEGMENTS.find((s) => s.kind === 'streak_freeze')!;
  const badge = SPIN_SEGMENTS.find((s) => s.kind === 'badge')!;
  const quiz = SPIN_SEGMENTS.find((s) => s.kind === 'extra_quiz')!;
  let state = applySpinResult(after, freeze, spunAt + SPIN_COOLDOWN_MS);
  state = applySpinResult(state, badge, spunAt + 2 * SPIN_COOLDOWN_MS);
  // Duplicate gift: counts up, badge not re-added, converts to bonus XP.
  state = applySpinResult(state, badge, spunAt + 3 * SPIN_COOLDOWN_MS);
  state = applySpinResult(state, quiz, spunAt + 4 * SPIN_COOLDOWN_MS);
  assert.equal(state.streakFreezes, 1);
  assert.equal(state.badges.length, 1);
  assert.equal(state.extraQuizzes, 1);
  assert.equal(giftCount(state, badge.id), 2);
  assert.equal(unlockedGiftCount(state), 4);
  assert.equal(state.totalBonusXp, 50 + badge.xp * 2 + DUPLICATE_GIFT_XP + quiz.xp);
  assert.equal(state.history[0].segmentId, quiz.id);
});

test('every wheel segment has a collectible gift', () => {
  assert.equal(SPIN_GIFTS.length, SPIN_SEGMENTS.length);
  for (const segment of SPIN_SEGMENTS) {
    assert.ok(SPIN_GIFTS.some((g) => g.id === segment.id && g.name && g.kindLabel), segment.id);
  }
  const kinds = new Set(SPIN_GIFTS.map((g) => g.kind));
  for (const kind of ['xp_pack', 'badge', 'streak_freeze', 'avatar_frame', 'theme']) {
    assert.ok(kinds.has(kind as never), kind);
  }
});

test('parseSpinState tolerates corrupt storage and sanitises values', () => {
  assert.deepEqual(parseSpinState(null), EMPTY_SPIN_STATE);
  assert.deepEqual(parseSpinState('not json'), EMPTY_SPIN_STATE);
  assert.deepEqual(parseSpinState('42'), EMPTY_SPIN_STATE);
  const parsed = parseSpinState(
    JSON.stringify({
      lastSpinDateKey: '31-12-2026',
      totalBonusXp: -20,
      streakFreezes: 2.9,
      extraQuizzes: 'x',
      badges: ['Star Scholar Badge', 7, ''],
      history: [{ dateKey: '2026-12-31', segmentId: 'xp-10', title: '10 Bonus XP', xp: 10 }, null],
    })
  );
  assert.equal(parsed.lastSpinDateKey, '');
  assert.equal(parsed.lastSpinAt, null);
  assert.equal(parsed.totalBonusXp, 0);
  assert.equal(parsed.streakFreezes, 2);
  assert.equal(parsed.extraQuizzes, 0);
  assert.deepEqual(parsed.badges, ['Star Scholar Badge']);
  assert.equal(parsed.history.length, 1);
});

test('legacy calendar-day state migrates to a 24h cooldown + gifts from history', () => {
  const legacy = parseSpinState(
    JSON.stringify({
      lastSpinDateKey: '2026-12-31',
      totalBonusXp: 60,
      badges: ['Star Scholar Badge'],
      history: [
        { dateKey: '2026-12-31', segmentId: 'badge-star', title: 'Star Scholar Badge', xp: 5 },
        { dateKey: '2026-12-30', segmentId: 'xp-50', title: '50 Bonus XP', xp: 50 },
        { dateKey: '2026-12-29', segmentId: 'xp-50', title: '50 Bonus XP', xp: 50 },
      ],
    })
  );
  // End of the legacy spin day: cooldown never shortened by migration.
  assert.equal(legacy.lastSpinAt, new Date('2026-12-31T23:59:59').getTime());
  assert.equal(canSpin(legacy, new Date(2027, 0, 1, 12, 0).getTime()), false);
  assert.equal(canSpin(legacy, legacy.lastSpinAt! + SPIN_COOLDOWN_MS), true);
  assert.equal(giftCount(legacy, 'xp-50'), 2);
  assert.equal(isGiftUnlocked(legacy, 'badge-star'), true);
  assert.equal(unlockedGiftCount(legacy), 2);
});

test('parseSpinState sanitises gift counts and drops unknown gifts', () => {
  const parsed = parseSpinState(
    JSON.stringify({
      lastSpinAt: 1767225600000,
      gifts: { 'xp-10': 3.9, 'not-a-gift': 5, 'xp-25': -2, 'xp-15': 'x' },
    })
  );
  assert.equal(parsed.lastSpinAt, 1767225600000);
  assert.deepEqual(parsed.gifts, { 'xp-10': 3 });
});
