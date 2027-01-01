import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalFlashcardsFromText,
  buildLocalQuizFromText,
  cleanStudyText,
  guessSubject,
  hasEnoughStudyText,
} from './noteStudy';

const NOTE = `
# Photosynthesis
Photosynthesis is the process by which green plants make glucose using sunlight, water and carbon dioxide.
Chlorophyll is the green pigment in leaves that absorbs sunlight for photosynthesis.
The mitochondria is the organelle that produces energy for the cell through respiration.
Glucose is a simple sugar that stores chemical energy produced during photosynthesis.
Oxygen is released as a by-product when water molecules are split in the chloroplast.
`;

test('cleanStudyText strips markdown', () => {
  assert.equal(cleanStudyText('# Title\n\n**Bold** word'), 'Title. Bold word');
  assert.equal(hasEnoughStudyText('too short'), false);
  assert.equal(hasEnoughStudyText(NOTE), true);
});

test('local flashcards turn definitions into What-is cards', () => {
  const cards = buildLocalFlashcardsFromText('Photosynthesis', NOTE, 8);
  assert.ok(cards.length >= 4);
  assert.ok(cards.some((c) => c.question === 'What is Photosynthesis?'));
  assert.ok(cards.some((c) => c.question === 'What is Chlorophyll?'));
  assert.ok(cards.every((c) => c.question.trim() && c.answer.trim()));
  // degenerate input still yields one honest card, empty yields none
  assert.equal(buildLocalFlashcardsFromText('X', 'short text here').length, 1);
  assert.equal(buildLocalFlashcardsFromText('X', '   ').length, 0);
});

test('local quiz builds grounded cloze MCQs with the answer in options', () => {
  const questions = buildLocalQuizFromText('Photosynthesis', NOTE, 5);
  assert.ok(questions.length >= 3);
  for (const q of questions) {
    assert.equal(q.type, 'mcq');
    assert.ok(q.options && q.options.length >= 3);
    assert.ok(q.options?.includes(q.correctAnswer));
    assert.ok(q.prompt.includes('_____'));
    assert.ok(q.explanation.length > 20);
    // options are unique
    assert.equal(new Set(q.options).size, q.options?.length);
  }
  assert.deepEqual(buildLocalQuizFromText('X', 'tiny.'), []);
});

test('guessSubject maps keywords to real subject ids', () => {
  assert.equal(guessSubject('Newton laws', 'force velocity momentum newton').subjectId, 'physics');
  assert.equal(guessSubject('Cells', 'dna cell protein enzyme gene').subjectId, 'biology');
  assert.equal(guessSubject('Random', 'nothing recognisable here at all').subjectId, 'general');
});
