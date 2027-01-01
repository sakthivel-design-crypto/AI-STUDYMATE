import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImportantQAFileName,
  importantQACounts,
  importantQALanguageLabel,
  importantQATotalCount,
  marksSectionLabel,
  wrapTextLines,
  type ImportantQASet,
} from './exportUtils';
import {
  NOTO_TAMIL_FONT_URLS,
  loadNotoSansTamilFonts,
  resetPdfFontCacheForTests,
} from './pdfFonts';

const item = (id: string, marks: number) => ({
  id,
  marks,
  question: 'ஒளிச்சேர்க்கை என்றால் என்ன?',
  answer: 'தாவரங்கள் சூரிய ஒளியைப் பயன்படுத்தி உணவு தயாரிக்கும் செயல்முறை.',
  keywords: ['ஒளிச்சேர்க்கை'],
});

const qaSet: ImportantQASet = {
  subject: 'உயிரியல்',
  language: 'tamil',
  source: 'ai',
  groups: { 1: [item('a', 1), item('b', 1)], 2: [item('c', 2)], 5: [], 16: [item('d', 16)] },
  generatedAt: '2026-12-31T00:00:00.000Z',
};

test('marksSectionLabel uses Tamil labels for Tamil sets', () => {
  assert.equal(marksSectionLabel(1, 'tamil'), '1 மதிப்பெண் வினாக்கள்');
  assert.equal(marksSectionLabel(16, 'tamil'), '16 மதிப்பெண் வினாக்கள்');
  assert.equal(marksSectionLabel(1, 'english'), '1 Mark Questions');
  assert.equal(marksSectionLabel(5, 'simple_english'), '5 Marks Questions');
});

test('counts cover all mark groups including empty ones', () => {
  assert.deepEqual(importantQACounts(qaSet), [
    { marks: 1, count: 2 },
    { marks: 2, count: 1 },
    { marks: 5, count: 0 },
    { marks: 16, count: 1 },
  ]);
  assert.equal(importantQATotalCount(qaSet), 4);
  assert.equal(importantQALanguageLabel('tamil'), 'தமிழ் (Tamil)');
});

test('buildImportantQAFileName sanitizes and forces .pdf', () => {
  assert.equal(buildImportantQAFileName('Photosynthesis Class 10'), 'Photosynthesis_Class_10_important_qa.pdf');
  assert.equal(buildImportantQAFileName('x', 'My Notes.PDF'), 'My_Notes.pdf');
  // Pure-Tamil title has no ASCII to keep: suffix still gives a safe name.
  assert.equal(buildImportantQAFileName('ஒளிச்சேர்க்கை'), 'important_qa.pdf');
});

test('wrapTextLines wraps by measured width and hard-splits long tokens', () => {
  const measure = (s: string) => Array.from(s).length * 10;
  const lines = wrapTextLines('ஒளிச்சேர்க்கை என்பது தாவரங்கள் உணவு தயாரிக்கும் செயல்முறை', 120, measure);
  assert.ok(lines.length > 1);
  for (const line of lines) assert.ok(measure(line) <= 120, line);
  // No characters lost/reordered (a hard split may add a line break).
  assert.equal(
    lines.join('').replace(/\s/g, ''),
    'ஒளிச்சேர்க்கைஎன்பதுதாவரங்கள்உணவுதயாரிக்கும்செயல்முறை'
  );
  // A line never starts with a bare Tamil combining sign.
  for (const line of lines) assert.ok(!/^[\u0BBE-\u0BCD\u0BD7]/.test(line), line);

  const split = wrapTextLines('https://www.youtube.com/watch?v=abcdefghijk', 100, measure);
  assert.ok(split.length > 1);
  for (const line of split) assert.ok(measure(line) <= 100, line);

  assert.deepEqual(wrapTextLines('one\n\ntwo', 1000, measure), ['one', '', 'two']);
  assert.deepEqual(wrapTextLines('', 1000, measure), ['']);
});

test('Tamil font URLs are direct Google Fonts TTFs', () => {
  for (const url of Object.values(NOTO_TAMIL_FONT_URLS)) {
    assert.match(url, /^https:\/\/fonts\.gstatic\.com\/s\/notosanstamil\/v\d+\/[\w-]+\.ttf$/);
  }
});

test('font load failure resolves null (PDF still produced) and allows retry', async () => {
  resetPdfFontCacheForTests();
  const failing = async () => {
    throw new Error('offline');
  };
  assert.equal(await loadNotoSansTamilFonts(failing), null);

  const ok = async () => ({
    ok: true,
    arrayBuffer: async () => new Uint8Array(2048).fill(7).buffer as ArrayBuffer,
  });
  const fonts = await loadNotoSansTamilFonts(ok);
  assert.ok(fonts && fonts.regular.length > 100 && fonts.bold.length > 100);
  resetPdfFontCacheForTests();
});
