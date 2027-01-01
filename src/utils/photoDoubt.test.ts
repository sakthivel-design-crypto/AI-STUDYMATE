import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TUTOR_QUESTION_MAX_CHARS,
  buildTutorQuestion,
  cleanExtractedText,
  friendlyAiError,
  isUsableExtractedText,
  ocrMimeForType,
  stripDataUrlPrefix,
  stripMarkdownForSpeech,
  validatePhotoFile,
} from './photoDoubt';

test('ocrMimeForType only accepts png/jpeg/webp (server schema)', () => {
  assert.equal(ocrMimeForType('image/png'), 'image/png');
  assert.equal(ocrMimeForType('image/jpeg'), 'image/jpeg');
  assert.equal(ocrMimeForType('image/jpg'), 'image/jpeg');
  assert.equal(ocrMimeForType('image/webp'), 'image/webp');
  assert.equal(ocrMimeForType('image/heic'), null);
  assert.equal(ocrMimeForType('application/pdf'), null);
});

test('validatePhotoFile gives friendly, specific errors', () => {
  assert.equal(validatePhotoFile({ type: 'image/jpeg', size: 500_000, name: 'q.jpg' }), null);
  assert.match(validatePhotoFile({ type: 'image/heic', size: 10, name: 'q.heic' }) ?? '', /HEIC/);
  assert.match(validatePhotoFile({ type: 'application/pdf', size: 10 }) ?? '', /image/);
  assert.match(validatePhotoFile({ type: 'image/gif', size: 10 }) ?? '', /not supported/);
  assert.match(validatePhotoFile({ type: 'image/png', size: 0 }) ?? '', /empty/);
  assert.match(
    validatePhotoFile({ type: 'image/png', size: 20 * 1024 * 1024 }) ?? '',
    /15 MB/
  );
});

test('stripDataUrlPrefix returns raw base64 for the OCR endpoint', () => {
  assert.equal(stripDataUrlPrefix('data:image/jpeg;base64,QUJD'), 'QUJD');
  assert.equal(stripDataUrlPrefix('QUJD'), 'QUJD');
});

test('cleanExtractedText + isUsableExtractedText', () => {
  assert.equal(cleanExtractedText('  Solve x+2=5  \n\n\n\nShow steps '), 'Solve x+2=5\n\nShow steps');
  assert.equal(isUsableExtractedText('Solve x + 2 = 5'), true);
  assert.equal(isUsableExtractedText('   '), false);
  assert.equal(isUsableExtractedText('?!'), false);
  assert.equal(isUsableExtractedText(''), false);
});

test('buildTutorQuestion wraps the question and respects the 2500-char cap', () => {
  const short = buildTutorQuestion('What is photosynthesis?');
  assert.match(short, /step by step/);
  assert.ok(short.endsWith('What is photosynthesis?'));

  const longPage = Array.from({ length: 200 }, (_, i) => `Line ${i}: explain concept ${i}.`).join('\n');
  const built = buildTutorQuestion(longPage);
  assert.ok(built.length <= TUTOR_QUESTION_MAX_CHARS, `length ${built.length}`);
  assert.ok(built.endsWith('…'));
});

test('stripMarkdownForSpeech removes formatting and follow-ups', () => {
  const spoken = stripMarkdownForSpeech(
    '## Answer\n**Step 1:** Add `2` to both sides.\n- Then divide.\n\nFOLLOW_UPS: Try another? | Why?'
  );
  assert.equal(spoken, 'Answer\nStep 1: Add 2 to both sides.\nThen divide.');
});

test('friendlyAiError maps endpoint codes to student messages', () => {
  assert.match(friendlyAiError({ code: 'NO_API_KEY', message: 'x' }), /not configured/);
  assert.match(friendlyAiError({ code: 'QUOTA_EXHAUSTED', message: 'x' }), /AI limit/);
  assert.match(friendlyAiError({ code: 'OFFLINE', message: 'x' }), /offline/);
  assert.match(friendlyAiError({ code: 'EMPTY_OUTPUT', message: 'x' }), /clearer/);
  assert.equal(friendlyAiError(new Error('Server said no')), 'Server said no');
  assert.match(friendlyAiError(null), /Retry/);
});
