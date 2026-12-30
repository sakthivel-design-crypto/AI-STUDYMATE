import { jsPDF } from 'jspdf';
import type { GeneratedAnswerItem, GeneratedQuestionItem, TranscriptSegment } from '../types';
import { formatTimestamp } from './youtubeUtils';

export interface TranscriptPdfMeta {
  url?: string;
  author?: string;
  durationSec?: number;
  languageLabel?: string;
}

function sanitizeFileName(name: string): string {
  const ascii = name
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return ascii || 'studymate_export';
}

function hasNonLatin1(text: string): boolean {
  // Detects Tamil and other Unicode scripts requiring HarfBuzz font shaping
  return /[^\u0000-\u00FF\u2010-\u2027\u2030-\u205E]/.test(text);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob(['\uFEFF' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createStyledPdfDoc(title: string, subtitle: string, metaLines: string[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 46;
  const maxWidth = pageWidth - marginX * 2;
  let y = 50;

  doc.setFillColor(13, 120, 173);
  doc.rect(0, 0, pageWidth, 10, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(18, 59, 86);
  const titleLines = doc.splitTextToSize(title, maxWidth);
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 21;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(13, 120, 173);
  doc.text(subtitle, marginX, y);
  y += 14;

  doc.setFontSize(9);
  doc.setTextColor(79, 110, 139);
  for (const line of metaLines) {
    if (!line.trim()) continue;
    const wrapped = doc.splitTextToSize(line, maxWidth);
    doc.text(wrapped, marginX, y);
    y += wrapped.length * 12;
  }

  y += 6;
  doc.setDrawColor(183, 232, 248);
  doc.setLineWidth(1);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      doc.setFillColor(13, 120, 173);
      doc.rect(0, 0, pageWidth, 6, 'F');
      y = 48;
    }
  };

  const finalize = (filename: string) => {
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(115, 138, 160);
      doc.setDrawColor(223, 245, 255);
      doc.line(marginX, pageHeight - 36, pageWidth - marginX, pageHeight - 36);
      doc.text('AI StudyMate', marginX, pageHeight - 22);
      doc.text(`Page ${p} of ${total}`, pageWidth - marginX, pageHeight - 22, { align: 'right' });
    }
    doc.save(filename);
  };

  return {
    doc,
    marginX,
    maxWidth,
    getY: () => y,
    setY: (next: number) => {
      y = next;
    },
    ensureSpace,
    finalize,
  };
}

interface UnicodeBlock {
  kind: 'badge' | 'heading' | 'body' | 'muted' | 'spacer';
  text?: string;
  indent?: number;
  color?: string;
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        // Wrap single extra-long tokens cleanly without horizontal cutoff
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of Array.from(word)) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines.length ? lines : [''];
}

/**
 * Renders Tamil and multi-script Unicode content onto crisp paginated A4 Canvas pages
 * using Chromium's HarfBuzz font shaping ("Noto Sans Tamil", "Plus Jakarta Sans")
 * and saves a real downloadable multi-page `.pdf` file without truncating long transcripts.
 */
async function generateUnicodePdf(params: {
  title: string;
  subtitle: string;
  metaLines: string[];
  blocks: UnicodeBlock[];
  filename: string;
}): Promise<'pdf'> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const PAGE_W = 1190;
  const PAGE_H = 1684;
  const MARGIN_X = 84;
  const TOP_Y = 82;
  const BOTTOM_Y = PAGE_H - 96;
  const MAX_W = PAGE_W - MARGIN_X * 2;
  const FONT_FAMILY = '"Noto Sans Tamil", "Plus Jakarta Sans", "Noto Sans", system-ui, sans-serif';

  const pages: HTMLCanvasElement[] = [];

  const createPage = (isFirst: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.fillStyle = '#0D78AD';
    ctx.fillRect(0, 0, PAGE_W, isFirst ? 18 : 10);
    pages.push(canvas);
    return { canvas, ctx };
  };

  let { ctx } = createPage(true);
  let y = TOP_Y;

  const ensureSpace = (needed: number) => {
    if (y + needed > BOTTOM_Y) {
      ({ ctx } = createPage(false));
      y = TOP_Y;
    }
  };

  // Document Title
  ctx.font = `700 32px ${FONT_FAMILY}`;
  ctx.fillStyle = '#123B56';
  for (const line of wrapCanvasText(ctx, params.title, MAX_W)) {
    ensureSpace(42);
    ctx.fillText(line, MARGIN_X, y);
    y += 40;
  }

  // Subtitle
  ctx.font = `600 20px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0D78AD';
  for (const line of wrapCanvasText(ctx, params.subtitle, MAX_W)) {
    ensureSpace(28);
    ctx.fillText(line, MARGIN_X, y);
    y += 28;
  }

  // Meta lines
  ctx.font = `500 17px ${FONT_FAMILY}`;
  ctx.fillStyle = '#4F6E8B';
  for (const m of params.metaLines.filter(Boolean)) {
    for (const line of wrapCanvasText(ctx, m, MAX_W)) {
      ensureSpace(24);
      ctx.fillText(line, MARGIN_X, y);
      y += 24;
    }
  }

  y += 10;
  ctx.strokeStyle = '#B7E8F8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, y);
  ctx.lineTo(PAGE_W - MARGIN_X, y);
  ctx.stroke();
  y += 28;

  // Content Blocks
  for (const block of params.blocks) {
    if (block.kind === 'spacer') {
      y += 14;
      continue;
    }
    const indent = block.indent || 0;
    const availW = MAX_W - indent;
    const text = block.text || '';

    if (block.kind === 'badge') {
      ctx.font = `700 18px ${FONT_FAMILY}`;
      ctx.fillStyle = block.color || '#0D78AD';
      const lines = wrapCanvasText(ctx, text, availW);
      ensureSpace(Math.min(lines.length * 26 + 18, 120));
      for (const line of lines) {
        ensureSpace(26);
        ctx.fillText(line, MARGIN_X + indent, y);
        y += 26;
      }
    } else if (block.kind === 'heading') {
      ctx.font = `700 21px ${FONT_FAMILY}`;
      ctx.fillStyle = block.color || '#123B56';
      const lines = wrapCanvasText(ctx, text, availW);
      for (const line of lines) {
        ensureSpace(30);
        ctx.fillText(line, MARGIN_X + indent, y);
        y += 29;
      }
    } else if (block.kind === 'muted') {
      ctx.font = `400 18px ${FONT_FAMILY}`;
      ctx.fillStyle = block.color || '#456A84';
      const lines = wrapCanvasText(ctx, text, availW);
      for (const line of lines) {
        ensureSpace(26);
        ctx.fillText(line, MARGIN_X + indent, y);
        y += 26;
      }
    } else {
      ctx.font = `400 20px ${FONT_FAMILY}`;
      ctx.fillStyle = block.color || '#1C2E42';
      const lines = wrapCanvasText(ctx, text, availW);
      for (const line of lines) {
        ensureSpace(28);
        ctx.fillText(line, MARGIN_X + indent, y);
        y += 28;
      }
    }
  }

  // Stamp clean footers and assemble multi-page jsPDF binary
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pdfW = doc.internal.pageSize.getWidth();
  const pdfH = doc.internal.pageSize.getHeight();
  const total = pages.length;

  pages.forEach((canvas, idx) => {
    const pCtx = canvas.getContext('2d')!;
    pCtx.strokeStyle = '#DFF5FF';
    pCtx.lineWidth = 2;
    pCtx.beginPath();
    pCtx.moveTo(MARGIN_X, PAGE_H - 68);
    pCtx.lineTo(PAGE_W - MARGIN_X, PAGE_H - 68);
    pCtx.stroke();

    pCtx.font = `500 16px ${FONT_FAMILY}`;
    pCtx.fillStyle = '#738AA0';
    pCtx.fillText('AI StudyMate', MARGIN_X, PAGE_H - 38);
    const pageStr = `Page ${idx + 1} of ${total}`;
    const pw = pCtx.measureText(pageStr).width;
    pCtx.fillText(pageStr, PAGE_W - MARGIN_X - pw, PAGE_H - 38);

    if (idx > 0) doc.addPage();
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  });

  doc.save(params.filename);
  return 'pdf';
}

export function exportTranscriptTxt(title: string, segments: TranscriptSegment[], meta?: TranscriptPdfMeta): void {
  const lines = [
    `${title} — Original Transcript`,
    '='.repeat(Math.min(60, title.length + 22)),
    ...(meta?.languageLabel ? [`Language: ${meta.languageLabel}`] : []),
    ...(meta?.author ? [`Channel: ${meta.author}`] : []),
    ...(meta?.url ? [`URL: ${meta.url}`] : []),
    ...(meta?.durationSec ? [`Duration: ${formatTimestamp(meta.durationSec)}`] : []),
    '',
    ...segments.map(
      (s) => `[${formatTimestamp(s.startSec)}] ${s.speaker ? `${s.speaker}: ` : ''}${s.text}`
    ),
  ];
  downloadTextFile(`${sanitizeFileName(title)}_transcript.txt`, lines.join('\n'));
}

export async function exportTranscriptPdf(
  title: string,
  segments: TranscriptSegment[],
  meta?: TranscriptPdfMeta
): Promise<'pdf'> {
  const combined = `${title}\n${meta?.author || ''}\n${meta?.languageLabel || ''}\n${segments
    .map((s) => `${s.speaker || ''} ${s.text}`)
    .join('\n')}`;

  if (hasNonLatin1(combined)) {
    const blocks: UnicodeBlock[] = [];
    for (const s of segments) {
      blocks.push({
        kind: 'badge',
        text: `[${formatTimestamp(s.startSec)}]${s.speaker ? ` ${s.speaker}:` : ''}`,
      });
      blocks.push({
        kind: 'body',
        text: s.text,
        indent: 12,
      });
      blocks.push({ kind: 'spacer' });
    }
    return generateUnicodePdf({
      title,
      subtitle: 'Original Verbatim Video Transcript',
      metaLines: [
        meta?.languageLabel ? `Language: ${meta.languageLabel}` : '',
        meta?.author ? `Source: ${meta.author}` : '',
        meta?.url ? `Video URL: ${meta.url}` : '',
        meta?.durationSec ? `Duration: ${formatTimestamp(meta.durationSec)}` : '',
        `Segments: ${segments.length} · Exported: ${new Date().toLocaleDateString()}`,
      ],
      blocks,
      filename: `${sanitizeFileName(title)}_transcript.pdf`,
    });
  }

  const pdf = createStyledPdfDoc(
    title,
    'Original Verbatim Video Transcript',
    [
      meta?.languageLabel ? `Language: ${meta.languageLabel}` : '',
      meta?.author ? `Source: ${meta.author}` : '',
      meta?.url ? `Video URL: ${meta.url}` : '',
      meta?.durationSec ? `Duration: ${formatTimestamp(meta.durationSec)}` : '',
      `Segments: ${segments.length} · Exported: ${new Date().toLocaleDateString()}`,
    ]
  );

  for (const s of segments) {
    const prefix = `[${formatTimestamp(s.startSec)}]${s.speaker ? ` ${s.speaker}:` : ''}`;
    pdf.doc.setFont('helvetica', 'bold');
    pdf.doc.setFontSize(9.5);
    const bodyLines = pdf.doc.splitTextToSize(s.text, pdf.maxWidth - 8);
    const blockHeight = 14 + bodyLines.length * 13 + 8;
    pdf.ensureSpace(Math.min(blockHeight, 120));

    pdf.doc.setTextColor(13, 120, 173);
    pdf.doc.text(prefix, pdf.marginX, pdf.getY());
    pdf.setY(pdf.getY() + 13);

    pdf.doc.setFont('helvetica', 'normal');
    pdf.doc.setFontSize(10);
    pdf.doc.setTextColor(28, 46, 66);
    for (const line of bodyLines) {
      pdf.ensureSpace(16);
      pdf.doc.text(line, pdf.marginX + 6, pdf.getY());
      pdf.setY(pdf.getY() + 13.5);
    }
    pdf.setY(pdf.getY() + 6);
  }

  pdf.finalize(`${sanitizeFileName(title)}_transcript.pdf`);
  return 'pdf';
}

function buildAnswerUnicodeBlocks(q: GeneratedQuestionItem, a?: GeneratedAnswerItem): UnicodeBlock[] {
  const blocks: UnicodeBlock[] = [];
  const marksTag = a?.marks ? `${a.marks} Marks` : `${q.marks} Marks`;
  blocks.push({
    kind: 'badge',
    text: `Q${q.number} · ${marksTag}${q.topic ? ` · ${q.topic}` : ''}${
      typeof q.timestampSec === 'number' ? ` · [${formatTimestamp(q.timestampSec)}]` : ''
    }`,
  });
  blocks.push({ kind: 'heading', text: q.prompt });
  if (q.options?.length) {
    q.options.forEach((opt, i) => {
      blocks.push({ kind: 'muted', text: `${String.fromCharCode(65 + i)}) ${opt}`, indent: 14 });
    });
  }
  if (a) {
    blocks.push({ kind: 'badge', text: `Answer (${a.marks ?? q.marks} Marks)`, indent: 12, color: '#0A618D' });
    blocks.push({ kind: 'body', text: a.answer, indent: 12 });
    if (a.explanation) {
      blocks.push({ kind: 'muted', text: `Explanation: ${a.explanation}`, indent: 12 });
    }
    if (a.videoBasis) {
      blocks.push({ kind: 'muted', text: `From Video: ${a.videoBasis}`, indent: 12 });
    }
    if (a.verifiedAdditions) {
      blocks.push({ kind: 'muted', text: `Verified Additions: ${a.verifiedAdditions}`, indent: 12 });
    }
    if (a.corrections) {
      blocks.push({ kind: 'muted', text: `Corrections: ${a.corrections}`, indent: 12, color: '#B45309' });
    }
    if (a.diagramOrComparison) {
      blocks.push({ kind: 'muted', text: `Diagram / Comparison:\n${a.diagramOrComparison}`, indent: 12 });
    }
    if (a.verificationStatus === 'verified' && a.references && a.references.length > 0) {
      blocks.push({
        kind: 'badge',
        text: `Google-Verified Sources (${a.references.length}):`,
        indent: 12,
        color: '#047857',
      });
      a.references.forEach((ref, i) => {
        blocks.push({ kind: 'muted', text: `${i + 1}. ${ref.title} — ${ref.url}`, indent: 18 });
      });
    } else if (a.verificationNote) {
      blocks.push({ kind: 'muted', text: `Verification: ${a.verificationNote}`, indent: 12 });
    }
    if (a.keywords.length) {
      blocks.push({ kind: 'badge', text: `Keywords: ${a.keywords.join(', ')}`, indent: 12, color: '#0A618D' });
    }
  }
  blocks.push({ kind: 'spacer' });
  return blocks;
}

function writeAsciiAnswerBlocks(
  pdf: ReturnType<typeof createStyledPdfDoc>,
  q: GeneratedQuestionItem,
  a?: GeneratedAnswerItem
): void {
  const marksTag = a?.marks ? `${a.marks} Marks` : `${q.marks} Marks`;
  pdf.ensureSpace(58);
  pdf.doc.setFont('helvetica', 'bold');
  pdf.doc.setFontSize(9.5);
  pdf.doc.setTextColor(13, 120, 173);
  pdf.doc.text(
    `Q${q.number} · ${marksTag}${q.topic ? ` · ${q.topic}` : ''}${typeof q.timestampSec === 'number' ? ` [${formatTimestamp(q.timestampSec)}]` : ''}`,
    pdf.marginX,
    pdf.getY()
  );
  pdf.setY(pdf.getY() + 13);

  pdf.doc.setFont('helvetica', 'bold');
  pdf.doc.setFontSize(10.5);
  pdf.doc.setTextColor(18, 59, 86);
  for (const l of pdf.doc.splitTextToSize(q.prompt, pdf.maxWidth)) {
    pdf.ensureSpace(15);
    pdf.doc.text(l, pdf.marginX, pdf.getY());
    pdf.setY(pdf.getY() + 14);
  }

  if (a) {
    const writeSection = (label: string, value: string, italic = false, r = 28, g = 46, b = 66) => {
      if (!value.trim()) return;
      pdf.doc.setFont('helvetica', 'bold');
      pdf.doc.setFontSize(9);
      pdf.doc.setTextColor(13, 120, 173);
      pdf.ensureSpace(15);
      pdf.doc.text(label, pdf.marginX + 6, pdf.getY());
      pdf.setY(pdf.getY() + 12);

      pdf.doc.setFont('helvetica', italic ? 'italic' : 'normal');
      pdf.doc.setFontSize(9.5);
      pdf.doc.setTextColor(r, g, b);
      for (const l of pdf.doc.splitTextToSize(value, pdf.maxWidth - 10)) {
        pdf.ensureSpace(14);
        pdf.doc.text(l, pdf.marginX + 8, pdf.getY());
        pdf.setY(pdf.getY() + 13);
      }
      pdf.setY(pdf.getY() + 3);
    };

    writeSection(`Answer (${a.marks ?? q.marks} Marks):`, a.answer);
    if (a.explanation) writeSection('Simple Explanation:', a.explanation, true, 70, 100, 125);
    if (a.videoBasis) writeSection('What the Video Explains:', a.videoBasis, false, 51, 65, 85);
    if (a.verifiedAdditions) writeSection('Google-Verified Additions:', a.verifiedAdditions, false, 6, 95, 70);
    if (a.corrections) writeSection('Corrections / Clarifications:', a.corrections, false, 180, 83, 9);
    if (a.diagramOrComparison) writeSection('Diagram / Comparison:', a.diagramOrComparison, false, 30, 58, 138);

    if (a.verificationStatus === 'verified' && a.references && a.references.length > 0) {
      const refText = a.references.map((ref, idx) => `${idx + 1}. ${ref.title} — ${ref.url}`).join('\n');
      writeSection('Cited Google References:', refText, false, 4, 120, 87);
    } else if (a.verificationNote) {
      writeSection('Verification Status:', a.verificationNote, true, 100, 116, 139);
    }

    if (a.keywords.length) {
      pdf.doc.setFont('helvetica', 'bold');
      pdf.doc.setFontSize(8.5);
      pdf.doc.setTextColor(13, 120, 173);
      for (const l of pdf.doc.splitTextToSize(`Keywords: ${a.keywords.join(', ')}`, pdf.maxWidth - 8)) {
        pdf.ensureSpace(13);
        pdf.doc.text(l, pdf.marginX + 6, pdf.getY());
        pdf.setY(pdf.getY() + 12);
      }
    }
  }
  pdf.setY(pdf.getY() + 10);
}

export async function exportSingleMarkAnswerPdf(
  title: string,
  question: GeneratedQuestionItem,
  answer: GeneratedAnswerItem
): Promise<'pdf'> {
  const marksVal = answer.marks ?? question.marks ?? 2;
  const filename = `${sanitizeFileName(title)}_Q${question.number}_${marksVal}marks_answer.pdf`;
  const combined = `${title} ${question.prompt} ${answer.answer} ${answer.explanation} ${answer.videoBasis || ''} ${answer.verifiedAdditions || ''} ${answer.corrections || ''} ${answer.diagramOrComparison || ''} ${answer.keywords.join(' ')}`;

  if (hasNonLatin1(combined)) {
    return generateUnicodePdf({
      title,
      subtitle: `Q${question.number} — ${marksVal} Marks Exam Answer`,
      metaLines: [
        `Verification: ${answer.verificationStatus === 'verified' && (answer.references?.length || 0) > 0 ? 'Google-Verified with Citations' : 'Transcript-Grounded (Unverified)'}`,
        `Exported: ${new Date().toLocaleDateString()}`,
      ],
      blocks: buildAnswerUnicodeBlocks(question, answer),
      filename,
    });
  }

  const pdf = createStyledPdfDoc(title, `Q${question.number} — ${marksVal} Marks Exam Answer`, [
    `Verification: ${answer.verificationStatus === 'verified' && (answer.references?.length || 0) > 0 ? 'Google-Verified with Citations' : 'Transcript-Grounded (Unverified)'} · Exported: ${new Date().toLocaleDateString()}`,
  ]);
  writeAsciiAnswerBlocks(pdf, question, answer);
  pdf.finalize(filename);
  return 'pdf';
}

export async function exportCombinedQAPdf(
  title: string,
  questions: GeneratedQuestionItem[],
  answers: GeneratedAnswerItem[]
): Promise<'pdf'> {
  const ansMap = new Map(answers.map((a) => [a.number, a]));
  const sample =
    questions.map((q) => `${q.prompt} ${(q.options || []).join(' ')}`).join(' ') +
    ' ' +
    answers
      .map(
        (a) =>
          `${a.answer} ${a.explanation} ${a.videoBasis || ''} ${a.verifiedAdditions || ''} ${a.corrections || ''} ${a.diagramOrComparison || ''} ${a.keywords.join(' ')}`
      )
      .join(' ');

  if (hasNonLatin1(`${title} ${sample}`)) {
    const blocks: UnicodeBlock[] = [];
    for (const q of questions) {
      blocks.push(...buildAnswerUnicodeBlocks(q, ansMap.get(q.number)));
    }
    return generateUnicodePdf({
      title,
      subtitle: 'Questions & Answers Study Guide',
      metaLines: [`Questions: ${questions.length} · Answers: ${answers.length} · Exported: ${new Date().toLocaleDateString()}`],
      blocks,
      filename: `${sanitizeFileName(title)}_qa.pdf`,
    });
  }

  const pdf = createStyledPdfDoc(title, 'Questions & Answers Study Guide', [
    `Questions: ${questions.length} · Answers: ${answers.length} · Exported: ${new Date().toLocaleDateString()}`,
  ]);

  for (const q of questions) {
    writeAsciiAnswerBlocks(pdf, q, ansMap.get(q.number));
  }

  pdf.finalize(`${sanitizeFileName(title)}_qa.pdf`);
  return 'pdf';
}

export function exportQATxt(
  title: string,
  questions: GeneratedQuestionItem[],
  answers: GeneratedAnswerItem[]
): void {
  const ansMap = new Map(answers.map((a) => [a.number, a]));
  const lines = [
    `${title} — Questions & Answers`,
    '='.repeat(Math.min(60, title.length + 24)),
    '',
    '--- QUESTIONS ---',
    '',
  ];
  for (const q of questions) {
    lines.push(`Q${q.number}${q.topic ? ` (${q.topic})` : ''}${typeof q.timestampSec === 'number' ? ` [${formatTimestamp(q.timestampSec)}]` : ''}: ${q.prompt}`);
    if (q.options?.length) {
      q.options.forEach((opt, i) => lines.push(`  ${String.fromCharCode(65 + i)}) ${opt}`));
    }
    lines.push('');
  }
  lines.push('--- ANSWERS ---', '');
  for (const q of questions) {
    const a = ansMap.get(q.number);
    if (!a) continue;
    lines.push(`A${q.number} (${a.marks ?? q.marks} Marks): ${a.answer}`);
    if (a.explanation) lines.push(`Explanation: ${a.explanation}`);
    if (a.videoBasis) lines.push(`From Video: ${a.videoBasis}`);
    if (a.verifiedAdditions) lines.push(`Verified Additions: ${a.verifiedAdditions}`);
    if (a.corrections) lines.push(`Corrections: ${a.corrections}`);
    if (a.diagramOrComparison) lines.push(`Diagram / Comparison:\n${a.diagramOrComparison}`);
    if (a.verificationStatus === 'verified' && a.references?.length) {
      lines.push(`Google-Verified Sources: ${a.references.map((r) => `${r.title} (${r.url})`).join('; ')}`);
    } else if (a.verificationNote) {
      lines.push(`Verification: ${a.verificationNote}`);
    }
    if (a.keywords.length) lines.push(`Keywords: ${a.keywords.join(', ')}`);
    lines.push('');
  }
  downloadTextFile(`${sanitizeFileName(title)}_qa.txt`, lines.join('\n'));
}

/**
 * Exports an SVG diagram element directly to a crisp high-DPI PNG download.
 */
export function exportSvgElementToPng(svgEl: SVGSVGElement | null, filename: string, width = 1200, height = 760): void {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#F8FCFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `${sanitizeFileName(filename)}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

/**
 * Exports an SVG diagram (Mind Map or Flowchart) directly as a real downloadable `.pdf` file
 * with proper Tamil/Unicode rendering via Chromium SVG-to-Canvas rasterization.
 */
export async function exportSvgElementToPdf(
  svgEl: SVGSVGElement | null,
  title: string,
  width = 1200,
  height = 760
): Promise<'pdf'> {
  if (!svgEl) return 'pdf';
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  await new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const landscape = width >= height;
        const doc = new jsPDF({
          orientation: landscape ? 'landscape' : 'portrait',
          unit: 'pt',
          format: 'a4',
        });
        const pageW = doc.internal.pageSize.getWidth();
        const pageH = doc.internal.pageSize.getHeight();
        const pad = 28;
        const topOffset = 52;
        const availW = pageW - pad * 2;
        const availH = pageH - topOffset - 36;
        const ratio = Math.min(availW / width, availH / height);
        const drawW = width * ratio;
        const drawH = height * ratio;
        const drawX = (pageW - drawW) / 2;

        doc.setFillColor(13, 120, 173);
        doc.rect(0, 0, pageW, 8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(18, 59, 86);
        doc.text(sanitizeFileName(title).replace(/_/g, ' '), pad, 30);

        const imgData = canvas.toDataURL('image/png');
        doc.addImage(imgData, 'PNG', drawX, topOffset, drawW, drawH, undefined, 'FAST');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(115, 138, 160);
        doc.text('AI StudyMate Diagram Export', pad, pageH - 16);

        doc.save(`${sanitizeFileName(title)}.pdf`);
      }
      URL.revokeObjectURL(url);
      resolve();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    img.src = url;
  });

  return 'pdf';
}

export interface NotePdfMeta {
  folder?: string;
  tags?: string[];
  updatedAt?: string;
  linkedDocName?: string;
}

export async function exportNotePdf(
  title: string,
  content: string,
  meta?: NotePdfMeta
): Promise<'pdf'> {
  const cleanTitle = title.trim() || 'Untitled Study Note';
  const cleanContent = content.trim() || '(Empty note content)';
  const combined = `${cleanTitle}\n${meta?.folder || ''}\n${meta?.tags?.join(', ') || ''}\n${cleanContent}`;

  const metaLines = [
    meta?.folder ? `Folder: ${meta.folder}` : '',
    meta?.tags && meta.tags.length > 0 ? `Tags: ${meta.tags.join(', ')}` : '',
    meta?.linkedDocName ? `Linked Document: ${meta.linkedDocName}` : '',
    `Last Updated: ${meta?.updatedAt ? new Date(meta.updatedAt).toLocaleDateString() : new Date().toLocaleDateString()}`,
  ].filter(Boolean);

  if (hasNonLatin1(combined)) {
    const blocks: UnicodeBlock[] = [];
    const paragraphs = cleanContent.split('\n');
    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        blocks.push({ kind: 'spacer' });
        continue;
      }
      if (trimmed.startsWith('# ') || trimmed.startsWith('## ') || trimmed.startsWith('### ')) {
        blocks.push({ kind: 'heading', text: trimmed.replace(/^#+\s*/, '') });
      } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
        blocks.push({ kind: 'body', text: `• ${trimmed.replace(/^[-*•]\s*/, '')}`, indent: 12 });
      } else if (/^\d+[\.\)]\s+/.test(trimmed)) {
        blocks.push({ kind: 'body', text: trimmed, indent: 12 });
      } else {
        blocks.push({ kind: 'body', text: trimmed });
      }
    }
    return generateUnicodePdf({
      title: cleanTitle,
      subtitle: 'AI StudyMate Note & Material',
      metaLines,
      blocks,
      filename: `${sanitizeFileName(cleanTitle)}_note.pdf`,
    });
  }

  const pdf = createStyledPdfDoc(cleanTitle, 'AI StudyMate Note & Material', metaLines);

  const paragraphs = cleanContent.split('\n');
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      pdf.setY(pdf.getY() + 10);
      continue;
    }

    if (trimmed.startsWith('# ') || trimmed.startsWith('## ') || trimmed.startsWith('### ')) {
      pdf.ensureSpace(28);
      pdf.doc.setFont('helvetica', 'bold');
      pdf.doc.setFontSize(12);
      pdf.doc.setTextColor(18, 59, 86);
      const headText = trimmed.replace(/^#+\s*/, '');
      for (const line of pdf.doc.splitTextToSize(headText, pdf.maxWidth)) {
        pdf.ensureSpace(16);
        pdf.doc.text(line, pdf.marginX, pdf.getY());
        pdf.setY(pdf.getY() + 15);
      }
      pdf.setY(pdf.getY() + 3);
    } else {
      pdf.doc.setFont('helvetica', 'normal');
      pdf.doc.setFontSize(10);
      pdf.doc.setTextColor(28, 46, 66);
      const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ');
      const prefix = isBullet ? '• ' : '';
      const bodyText = isBullet ? trimmed.replace(/^[-*•]\s*/, '') : trimmed;
      const bodyLines = pdf.doc.splitTextToSize(bodyText, pdf.maxWidth - (isBullet ? 12 : 0));

      for (const line of bodyLines) {
        pdf.ensureSpace(16);
        pdf.doc.text(prefix + line, pdf.marginX + (isBullet ? 12 : 0), pdf.getY());
        pdf.setY(pdf.getY() + 14);
      }
      pdf.setY(pdf.getY() + 4);
    }
  }

  pdf.finalize(`${sanitizeFileName(cleanTitle)}_note.pdf`);
  return 'pdf';
}

