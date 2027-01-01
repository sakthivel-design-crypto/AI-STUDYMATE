import type { DocumentChunk } from '../types';
import {
  chunkPages,
  computeContentHash,
  detectScannedDocument,
  type ExtractedPage,
} from './pdfUtils';
import { requestOcrForPage } from '../services/aiClient';

export interface ExtractionProgress {
  stage: 'validating' | 'extracting' | 'ocr' | 'chunking' | 'done';
  percent: number;
  message: string;
}

export interface ExtractedDocumentPayload {
  contentHash: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  wordCount: number;
  isScanned: boolean;
  ocrUsed: boolean;
  previewText: string;
  chunks: DocumentChunk[];
}

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB limit
const MAX_OCR_PAGES = 4; // cap automatic OCR calls per upload to preserve quota

export async function processPdfFile(
  file: File,
  onProgress?: (p: ExtractionProgress) => void
): Promise<ExtractedDocumentPayload> {
  onProgress?.({ stage: 'validating', percent: 8, message: 'Validating PDF document…' });

  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isText =
    file.type === 'text/plain' ||
    file.name.toLowerCase().endsWith('.txt') ||
    file.name.toLowerCase().endsWith('.md');

  if (!isPdf && !isText) {
    throw new Error('Unsupported file format. Please upload a PDF, TXT, or Markdown study document.');
  }
  if (file.size === 0) {
    throw new Error('This file appears to be empty.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File exceeds the 25 MB upload limit. Please compress or split the document.');
  }

  const buffer = await file.arrayBuffer();
  const contentHash = await computeContentHash(buffer);

  let pages: ExtractedPage[] = [];
  let ocrUsed = false;
  let isScanned = false;

  if (isText) {
    const rawText = new TextDecoder('utf-8').decode(buffer);
    const segments = rawText.match(/[\s\S]{1,2800}/g) ?? [rawText];
    pages = segments.map((text, idx) => ({ pageNumber: idx + 1, text }));
  } else {
    onProgress?.({ stage: 'extracting', percent: 22, message: 'Extracting text with page numbers…' });
    const pdfjsLib = await import('pdfjs-dist');
    // Configure bundled worker cleanly via Vite URL resolution
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
    }

    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    const pdfDoc = await loadingTask.promise;
    const totalPages = Math.min(pdfDoc.numPages, 250);

    // v15 speed: extract pages in parallel batches (pdf.js worker does
    // the heavy lifting off the main thread), progress per batch.
    pages = new Array(totalPages);
    const BATCH = 4;
    for (let start = 1; start <= totalPages; start += BATCH) {
      const batch = Array.from(
        { length: Math.min(BATCH, totalPages - start + 1) },
        (_, k) => start + k
      );
      await Promise.all(
        batch.map(async (i) => {
          const page = await pdfDoc.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          pages[i - 1] = { pageNumber: i, text: pageText };
          page.cleanup?.();
        })
      );
      const done = Math.min(totalPages, start + BATCH - 1);
      onProgress?.({
        stage: 'extracting',
        percent: 22 + Math.round((done / totalPages) * 38),
        message: `Reading page ${done} of ${totalPages}…`,
      });
    }

    isScanned = detectScannedDocument(pages);
    if (isScanned) {
      const pagesToOcr = Math.min(totalPages, MAX_OCR_PAGES);
      onProgress?.({
        stage: 'ocr',
        percent: 64,
        message: `Scanned PDF detected — running AI OCR on first ${pagesToOcr} pages…`,
      });
      for (let p = 1; p <= pagesToOcr; p++) {
        try {
          const page = await pdfDoc.getPage(p);
          const viewport = page.getViewport({ scale: 1.35 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          const base64 = dataUrl.split(',')[1];
          if (base64) {
            const ocrText = await requestOcrForPage(p, base64, 'image/jpeg');
            if (ocrText.trim()) {
              pages[p - 1] = { pageNumber: p, text: ocrText.trim() };
              ocrUsed = true;
            }
          }
        } catch {
          // Gracefully continue if OCR endpoint is unavailable or quota-limited
          break;
        }
      }
    }
  }

  onProgress?.({ stage: 'chunking', percent: 84, message: 'Building searchable knowledge chunks…' });
  const chunks = chunkPages(pages, 1400, 150);
  const fullText = pages.map((p) => p.text).join(' ');
  const wordCount = fullText.trim() ? fullText.trim().split(/\s+/).length : 0;

  onProgress?.({ stage: 'done', percent: 100, message: 'Document ready for analysis.' });
  return {
    contentHash,
    fileName: file.name,
    fileSize: file.size,
    pageCount: Math.max(1, pages.length),
    wordCount,
    isScanned,
    ocrUsed,
    previewText: fullText.slice(0, 1600).trim(),
    chunks,
  };
}
