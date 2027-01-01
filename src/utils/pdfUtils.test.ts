import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalExtractiveSummary,
  chunkPages,
  detectScannedDocument,
  formatFileSize,
  rankChunksForQuery,
} from './pdfUtils';

test('chunkPages preserves page metadata across chunks', () => {
  const pages = [
    { pageNumber: 1, text: 'Data preprocessing cleans raw data. Missing values are imputed carefully. '.repeat(20) },
    { pageNumber: 2, text: 'Feature scaling normalizes numerical columns before model training. '.repeat(20) },
  ];
  const chunks = chunkPages(pages, 600, 80);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0].pageStart, 1);
  assert.ok(chunks.some((c) => c.pageEnd === 2));
});

test('rankChunksForQuery prioritizes matching source excerpts', () => {
  const chunks = [
    { id: 'c0', index: 0, pageStart: 1, pageEnd: 1, text: 'Photosynthesis converts sunlight into chemical energy inside chloroplasts.' },
    { id: 'c1', index: 1, pageStart: 2, pageEnd: 2, text: 'Data preprocessing involves handling missing values, encoding, and normalization.' },
    { id: 'c2', index: 2, pageStart: 3, pageEnd: 3, text: 'Newton second law states force equals mass multiplied by acceleration.' },
  ];
  const top = rankChunksForQuery(chunks, 'What is data preprocessing?', 1);
  assert.equal(top[0].id, 'c1');
  assert.equal(top[0].pageStart, 2);
});

test('detectScannedDocument flags sparse text pages', () => {
  assert.equal(detectScannedDocument([{ pageNumber: 1, text: '  ' }]), true);
  assert.equal(
    detectScannedDocument([{ pageNumber: 1, text: 'This textbook page has plenty of extracted readable educational text for study.' }]),
    false
  );
});

test('buildLocalExtractiveSummary never invents facts and preserves page citations', () => {
  const chunks = [
    {
      id: 'c0',
      index: 0,
      pageStart: 3,
      pageEnd: 3,
      text: 'Data preprocessing is defined as transforming raw datasets into a clean analyzable format. Outliers can distort regression coefficients.',
    },
  ];
  const summary = buildLocalExtractiveSummary('analytics.pdf', chunks, 'definitions', 'english');
  assert.ok(summary.includes('p. 3'));
  assert.ok(summary.includes('Data preprocessing'));
  assert.equal(formatFileSize(2048), '2.0 KB');
});

test('buildLocalExtractiveSummary strips PDF meta/header lines and formats cleanly', () => {
  const chunks = [{
    id: 'c0', index: 0, pageStart: 1, pageEnd: 1,
    text: 'Photosynthesis - Study Notes AI StudyMate - Sample Test File Page 1 of 3 Photosynthesis - Complete Study Notes Subject: Biology | Class: 10 | Chapter: Life Processes. Photosynthesis is the process by which green plants make glucose using sunlight water and carbon dioxide. Chlorophyll in leaves absorbs sunlight energy for the reaction. Oxygen is released as a byproduct during photosynthesis in plants.',
  }];
  const summary = buildLocalExtractiveSummary('Study-Notes-Photosynthesis.pdf', chunks, 'quick', 'english');
  assert.ok(!summary.includes('Sample Test File'));
  assert.ok(!summary.includes('Page 1 of 3'));
  assert.ok(summary.includes('Key Points'));
  assert.ok(summary.includes('Chlorophyll'));
});
