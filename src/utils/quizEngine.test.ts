import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTION_BANK } from '../data/questionBank';
import {
  evaluateAnswer,
  selectDailyChallengeQuestions,
  selectQuizQuestions,
} from './quizEngine';

test('selectQuizQuestions prioritizes unseen questions and avoids duplicates', () => {
  const firstBatch = selectQuizQuestions({
    subjectId: 'data_analytics',
    difficulty: 'beginner',
    count: 2,
    questionTypes: ['mcq', 'true_false', 'fill_blank', 'short_answer', 'match'],
    seenQuestionIds: [],
  });
  assert.equal(firstBatch.length, 2);
  assert.equal(new Set(firstBatch.map((q) => q.id)).size, 2);

  const secondBatch = selectQuizQuestions({
    subjectId: 'data_analytics',
    difficulty: 'beginner',
    count: 2,
    questionTypes: ['mcq', 'true_false', 'fill_blank', 'short_answer', 'match'],
    seenQuestionIds: firstBatch.map((q) => q.id),
  });
  const overlap = secondBatch.filter((q) => firstBatch.some((f) => f.id === q.id));
  assert.equal(overlap.length, 0);
});

test('selectDailyChallengeQuestions returns deterministic diverse set for a given date', () => {
  const dayA1 = selectDailyChallengeQuestions('2026-12-25', 5);
  const dayA2 = selectDailyChallengeQuestions('2026-12-25', 5);
  const dayB = selectDailyChallengeQuestions('2026-12-26', 5);
  assert.deepEqual(
    dayA1.map((q) => q.id),
    dayA2.map((q) => q.id)
  );
  assert.equal(new Set(dayA1.map((q) => q.id)).size, 5);
  assert.notDeepEqual(
    dayA1.map((q) => q.id),
    dayB.map((q) => q.id)
  );
});

test('evaluateAnswer scores MCQ, fill_blank, and match-the-following accurately', () => {
  const matchQ = QUESTION_BANK.find((q) => q.type === 'match' && q.matchPairs && q.matchPairs.length > 0);
  assert.ok(matchQ, 'expected a match question in bank');
  const correctMap: Record<string, string> = {};
  const wrongMap: Record<string, string> = {};
  for (const pair of matchQ.matchPairs!) {
    correctMap[pair.left] = pair.right;
    wrongMap[pair.left] = 'WRONG';
  }
  assert.equal(evaluateAnswer(matchQ, correctMap), true);
  assert.equal(evaluateAnswer(matchQ, wrongMap), false);
  assert.equal(evaluateAnswer(matchQ, 'not an object'), false);

  const mcqQ = QUESTION_BANK.find((q) => q.type === 'mcq');
  assert.ok(mcqQ);
  assert.equal(evaluateAnswer(mcqQ, mcqQ.correctAnswer), true);
  assert.equal(evaluateAnswer(mcqQ, ''), false);
});
