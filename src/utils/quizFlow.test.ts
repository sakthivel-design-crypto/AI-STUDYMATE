import test from 'node:test';
import assert from 'node:assert/strict';
import { canAdvance, canSubmitAnswer, hasCompleteAnswer } from './quizFlow';

test('selection alone cannot advance; submit unlocks Next', () => {
  const q = { type: 'mcq' as const };
  assert.equal(canAdvance(false), false);
  assert.equal(canSubmitAnswer(q, undefined, false), false);
  assert.equal(canSubmitAnswer(q, '  ', false), false);
  assert.equal(canSubmitAnswer(q, 'Option A', false), true);
  // Once submitted the answer is locked and Next is unlocked.
  assert.equal(canSubmitAnswer(q, 'Option A', true), false);
  assert.equal(canAdvance(true), true);
});

test('text answers need non-empty input before submit', () => {
  for (const type of ['true_false', 'fill_blank', 'short_answer', 'numerical'] as const) {
    assert.equal(hasCompleteAnswer({ type }, ''), false);
    assert.equal(hasCompleteAnswer({ type }, 'answer'), true);
  }
});

test('match questions need every pair matched before submit', () => {
  const q = {
    type: 'match' as const,
    matchPairs: [
      { left: 'H2O', right: 'Water' },
      { left: 'CO2', right: 'Carbon dioxide' },
    ],
  };
  assert.equal(hasCompleteAnswer(q, undefined), false);
  assert.equal(hasCompleteAnswer(q, { H2O: 'Water' }), false);
  assert.equal(hasCompleteAnswer(q, { H2O: 'Water', CO2: '' }), false);
  assert.equal(hasCompleteAnswer(q, { H2O: 'Water', CO2: 'Carbon dioxide' }), true);
});
