import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerKeyFlowReducer,
  answerKeyStepNumber,
  initialAnswerKeyFlow,
  parseAnswerKeyTextLocally,
  validateAnswerKeyQuestions,
  type AnswerKeyFlowState,
} from './answerKeyFlow';
import type { AnswerKeyQuestion } from '../types';

function run(events: Parameters<typeof answerKeyFlowReducer>[1][]): AnswerKeyFlowState {
  return events.reduce(answerKeyFlowReducer, initialAnswerKeyFlow);
}

test('happy path: give -> extract -> review -> confirm prompt -> confirm -> submit -> success', () => {
  let state = run([{ type: 'KEY_PROVIDED' }]);
  assert.equal(state.stage, 'input');
  state = answerKeyFlowReducer(state, { type: 'EXTRACT_START' });
  assert.equal(state.stage, 'extracting');
  state = answerKeyFlowReducer(state, { type: 'EXTRACT_SUCCESS', source: 'ai' });
  assert.equal(state.stage, 'review');
  state = answerKeyFlowReducer(state, { type: 'REQUEST_CONFIRM' });
  assert.equal(state.stage, 'confirm_prompt');
  state = answerKeyFlowReducer(state, { type: 'CONFIRM' });
  assert.equal(state.stage, 'ready_to_submit');
  state = answerKeyFlowReducer(state, { type: 'SUBMIT_START' });
  assert.equal(state.stage, 'submitting');
  state = answerKeyFlowReducer(state, {
    type: 'SUBMIT_SUCCESS',
    version: 2,
    totalMarks: 20,
  });
  assert.equal(state.stage, 'success');
  assert.equal(state.submittedVersion, 2);
  assert.equal(state.submittedTotalMarks, 20);
  assert.equal(answerKeyStepNumber(state.stage), 5);
});

test('failures never stick: extract failure -> input, submit failure -> retry', () => {
  let state = run([
    { type: 'EXTRACT_START' },
    { type: 'EXTRACT_FAILURE', error: 'no text' },
  ]);
  assert.equal(state.stage, 'input');
  assert.equal(state.error, 'no text');

  state = run([
    { type: 'EXTRACT_SUCCESS', source: 'local' },
    { type: 'REQUEST_CONFIRM' },
    { type: 'CONFIRM' },
    { type: 'SUBMIT_START' },
    { type: 'SUBMIT_FAILURE', error: 'offline' },
  ]);
  assert.equal(state.stage, 'ready_to_submit');
  assert.equal(state.error, 'offline');
  // Retry from there reaches success.
  state = answerKeyFlowReducer(state, { type: 'SUBMIT_START' });
  state = answerKeyFlowReducer(state, {
    type: 'SUBMIT_SUCCESS',
    version: 1,
    totalMarks: 10,
  });
  assert.equal(state.stage, 'success');
});

test('cancel confirm and edits return to review (fresh confirm required)', () => {
  let state = run([
    { type: 'ADD_MANUAL_QUESTION' },
    { type: 'REQUEST_CONFIRM' },
    { type: 'CANCEL_CONFIRM' },
  ]);
  assert.equal(state.stage, 'review');

  state = run([
    { type: 'EXTRACT_SUCCESS', source: 'ai' },
    { type: 'REQUEST_CONFIRM' },
    { type: 'CONFIRM' },
    { type: 'EDIT_QUESTIONS' },
  ]);
  assert.equal(state.stage, 'review');

  // Editing source text with a draft keeps confirm reachable.
  state = answerKeyFlowReducer(state, { type: 'REQUEST_CONFIRM' });
  state = answerKeyFlowReducer(state, { type: 'EDIT_KEY_TEXT' });
  assert.equal(state.stage, 'review');
});

test('confirm/submit cannot be skipped from the wrong stage', () => {
  assert.equal(run([{ type: 'CONFIRM' }]).stage, 'input');
  assert.equal(run([{ type: 'REQUEST_CONFIRM' }]).stage, 'input');
  assert.equal(run([{ type: 'SUBMIT_START' }]).stage, 'input');
});

test('loading a saved key lands on success (confirmed) or review (draft)', () => {
  const confirmed = run([
    { type: 'LOAD_SAVED', confirmed: true, hasQuestions: true, version: 3, totalMarks: 15 },
  ]);
  assert.equal(confirmed.stage, 'success');
  assert.equal(confirmed.submittedVersion, 3);
  const draft = run([{ type: 'LOAD_SAVED', confirmed: false, hasQuestions: true }]);
  assert.equal(draft.stage, 'review');
  const none = run([{ type: 'LOAD_SAVED', confirmed: false, hasQuestions: false }]);
  assert.equal(none.stage, 'input');
});

const q = (patch: Partial<AnswerKeyQuestion>): AnswerKeyQuestion => ({
  id: 'q1',
  number: 1,
  type: 'short_answer',
  prompt: 'Q?',
  maxMarks: 2,
  expectedAnswer: 'A',
  ...patch,
});

test('validation requires answers and positive marks to confirm', () => {
  assert.equal(validateAnswerKeyQuestions([]).ok, false);
  assert.equal(validateAnswerKeyQuestions([q({})]).ok, true);
  const blank = validateAnswerKeyQuestions([q({ expectedAnswer: '  ' })]);
  assert.equal(blank.ok, false);
  assert.match(blank.problems[0], /Q1/);
  assert.equal(validateAnswerKeyQuestions([q({ maxMarks: 0 })]).ok, false);
});

test('local extraction parses numbered key lines with marks', () => {
  const questions = parseAnswerKeyTextLocally(
    [
      '1. Photosynthesis converts light energy into chemical energy (2 marks)',
      '2. Answer: 42 [5 marks]',
      'Q3) What is the SI unit of force? Answer: Newton',
      '4. Mitochondria is the powerhouse of the cell',
      'and produces ATP.',
    ].join('\n')
  );
  assert.equal(questions.length, 4);
  assert.match(questions[0].expectedAnswer, /Photosynthesis/);
  assert.equal(questions[0].maxMarks, 2);
  assert.equal(questions[1].expectedAnswer, '42');
  assert.equal(questions[1].maxMarks, 5);
  assert.match(questions[2].prompt, /SI unit/);
  assert.equal(questions[2].expectedAnswer, 'Newton');
  assert.match(questions[3].expectedAnswer, /ATP/);
  assert.equal(validateAnswerKeyQuestions(questions).ok, true);
});

test('local extraction falls back to one question per line; empty stays empty', () => {
  const questions = parseAnswerKeyTextLocally('Gravity pulls objects down\nWater boils at 100C');
  assert.equal(questions.length, 2);
  assert.equal(questions[0].expectedAnswer, 'Gravity pulls objects down');
  assert.deepEqual(parseAnswerKeyTextLocally(''), []);
  assert.deepEqual(parseAnswerKeyTextLocally('  \n '), []);
});
