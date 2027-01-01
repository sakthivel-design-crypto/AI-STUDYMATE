import test from 'node:test';
import assert from 'node:assert/strict';
import {
  daysLeftLabel,
  daysUntilExam,
  milestoneCheckKey,
  milestoneProgress,
  milestonesFor,
  nextExam,
  parseMilestoneChecks,
  pruneMilestoneChecks,
  sortExams,
  urgencyFor,
  validateExamInput,
} from './examCountdown';

const exam = { id: 'exam_1', title: 'Maths Final', subject: 'Mathematics', examDate: '2027-01-20' };

test('daysUntilExam / urgency / labels', () => {
  assert.equal(daysUntilExam('2027-01-20', '2027-01-13'), 7);
  assert.equal(daysUntilExam('2027-01-20', '2027-01-20'), 0);
  assert.equal(daysUntilExam('2027-01-20', '2027-01-21'), -1);
  assert.equal(urgencyFor(-1), 'past');
  assert.equal(urgencyFor(0), 'today');
  assert.equal(urgencyFor(3), 'critical');
  assert.equal(urgencyFor(7), 'soon');
  assert.equal(urgencyFor(14), 'near');
  assert.equal(urgencyFor(30), 'calm');
  assert.equal(daysLeftLabel(0), 'Exam today!');
  assert.equal(daysLeftLabel(1), 'Tomorrow!');
  assert.equal(daysLeftLabel(9), '9 days left');
});

test('milestones land 7/3/1/0 days before the exam', () => {
  const milestones = milestonesFor(exam);
  assert.deepEqual(milestones.map((m) => m.key), ['d7', 'd3', 'd1', 'd0']);
  assert.deepEqual(
    milestones.map((m) => m.date),
    ['2027-01-13', '2027-01-17', '2027-01-19', '2027-01-20'],
  );
  assert.match(milestones[0].detail, /Mathematics/);
});

test('milestone checks parse, prune and report progress', () => {
  const checks = parseMilestoneChecks(
    JSON.stringify({ 'exam_1:d7': true, 'exam_1:d3': false, 'gone:d7': true, junk: 'yes' }),
  );
  assert.deepEqual(checks, { 'exam_1:d7': true, 'gone:d7': true });
  assert.deepEqual(parseMilestoneChecks('nope'), {});
  assert.deepEqual(parseMilestoneChecks(null), {});

  const pruned = pruneMilestoneChecks(checks, [exam]);
  assert.deepEqual(pruned, { 'exam_1:d7': true });
  assert.deepEqual(milestoneProgress(exam, pruned), { done: 1, total: 4 });
  assert.equal(milestoneCheckKey('exam_1', 'd7'), 'exam_1:d7');
});

test('sortExams / nextExam / validation', () => {
  const exams = [
    { id: 'b', title: 'B', subject: 'Physics', examDate: '2027-02-01' },
    { id: 'a', title: 'A', subject: 'Maths', examDate: '2027-01-10' },
    { id: 'old', title: 'Old', subject: 'English', examDate: '2026-12-01' },
  ];
  assert.deepEqual(sortExams(exams).map((e) => e.id), ['old', 'a', 'b']);
  assert.equal(nextExam(exams, '2027-01-01')?.id, 'a');
  assert.equal(nextExam(exams, '2027-03-01'), null);
  assert.equal(validateExamInput({ subject: 'Maths', examDate: '2027-01-20' }), null);
  assert.ok(validateExamInput({ subject: ' ', examDate: '2027-01-20' }));
  assert.ok(validateExamInput({ subject: 'Maths', examDate: '20-01-2027' }));
});
