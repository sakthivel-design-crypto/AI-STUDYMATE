import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNextReview,
  evaluateObjectiveAnswer,
  isCardDueForReview,
  resolveSubmissionStatus,
} from './evaluationEngine.ts';
import type { AnswerKeyQuestion, Assignment, FlashcardItem } from '../types.ts';

test('evaluateObjectiveAnswer grades MCQ, fill_blank, numerical with tolerance, and defers subjective', () => {
  const mcq: AnswerKeyQuestion = { id: 'q1', number: 1, type: 'mcq', prompt: 'Unit of force?', maxMarks: 2, expectedAnswer: 'Newton' };
  assert.equal(evaluateObjectiveAnswer(mcq, 'newton')?.awardedMarks, 2);
  assert.equal(evaluateObjectiveAnswer(mcq, 'Joule')?.awardedMarks, 0);

  const num: AnswerKeyQuestion = { id: 'q2', number: 2, type: 'numerical', prompt: 'g?', maxMarks: 3, expectedAnswer: '9.81', numericTolerance: 0.05 };
  assert.equal(evaluateObjectiveAnswer(num, '9.8')?.awardedMarks, 3);
  assert.equal(evaluateObjectiveAnswer(num, '10.5')?.awardedMarks, 0);

  const subj: AnswerKeyQuestion = { id: 'q3', number: 3, type: 'short_answer', prompt: 'Explain inertia', maxMarks: 4, expectedAnswer: 'Resistance to motion change' };
  assert.equal(evaluateObjectiveAnswer(subj, 'Resistance'), null);
});

test('resolveSubmissionStatus handles upcoming, available, overdue, and evaluated states', () => {
  const base: Assignment = {
    id: 'a1', classId: 'c1', className: 'Physics', teacherId: 't1', teacherName: 'T',
    title: 'Test', subject: 'Physics', instructions: 'Do it', maxMarks: 10,
    dueDate: new Date(Date.now() + 86400000).toISOString(),
    allowResubmit: false, autoReleaseObjective: false, status: 'published',
    createdAt: '', updatedAt: '',
  };
  assert.equal(resolveSubmissionStatus(base, null, false), 'available');
  assert.equal(resolveSubmissionStatus({ ...base, dueDate: new Date(Date.now() - 86400000).toISOString() }, null, false), 'overdue');
  assert.equal(resolveSubmissionStatus(base, null, true), 'evaluated');
});

test('SM-2 spaced repetition scheduler advances intervals cleanly', () => {
  const card: FlashcardItem = { id: 'f1', question: 'Q', answer: 'A', status: 'new' };
  const afterGood = computeNextReview(card, 'good');
  assert.equal(afterGood.intervalDays, 1);
  const afterSecondGood = computeNextReview(afterGood, 'good');
  assert.equal(afterSecondGood.intervalDays, 3);
  assert.equal(afterSecondGood.status, 'learned');
  const afterAgain = computeNextReview(afterSecondGood, 'again');
  assert.equal(afterAgain.intervalDays, 0);
  assert.equal(isCardDueForReview(afterAgain, Date.now() + 1000), true);
});

test('v19: correct answers in natural formats score full, wrong score 0', async () => {
  const { evaluateSubjectiveLocally } = await import('./evaluationEngine.ts');
  const mcq: AnswerKeyQuestion = { id: 'q_1', number: 1, type: 'mcq', prompt: 'Powerhouse?', maxMarks: 2, expectedAnswer: 'B. Mitochondria' };
  assert.equal(evaluateObjectiveAnswer(mcq, 'B')?.awardedMarks, 2);
  assert.equal(evaluateObjectiveAnswer(mcq, 'Mitochondria')?.awardedMarks, 2);
  assert.equal(evaluateObjectiveAnswer(mcq, 'B. Mitochondria')?.awardedMarks, 2);
  assert.equal(evaluateObjectiveAnswer(mcq, 'A. Nucleus')?.awardedMarks, 0);
  const fill: AnswerKeyQuestion = { id: 'q_2', number: 2, type: 'fill_blank', prompt: 'Gas?', maxMarks: 2, expectedAnswer: 'oxygen' };
  assert.equal(evaluateObjectiveAnswer(fill, 'The gas released is oxygen.')?.awardedMarks, 2);
  const subj: AnswerKeyQuestion = { id: 'q_3', number: 3, type: 'short_answer', prompt: 'Define photosynthesis', maxMarks: 5, expectedAnswer: 'Photosynthesis is the process by which green plants make food using sunlight water and carbon dioxide releasing oxygen' };
  const good = evaluateSubjectiveLocally(subj, 'Photosynthesis is the process by which green plants make food using sunlight, water and carbon dioxide, releasing oxygen.');
  assert.ok(good.awardedMarks >= 4, `good=${good.awardedMarks}`);
  const bad = evaluateSubjectiveLocally(subj, 'Cricket is a game played with bat and ball.');
  assert.equal(bad.awardedMarks, 0);
});
