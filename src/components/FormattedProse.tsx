import React from 'react';
import { latexToReadableMath, parseInlineTokens } from '../utils/formatMath';

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens = parseInlineTokens(line);
  return tokens.map((tok, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (tok.type) {
      case 'bold':
        return (
          <strong key={key} className="font-semibold text-slate-900 dark:text-white">
            {tok.value}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic text-slate-800 dark:text-slate-100">
            {tok.value}
          </em>
        );
      case 'boldItalic':
        return (
          <strong key={key} className="font-semibold italic text-slate-900 dark:text-white">
            {tok.value}
          </strong>
        );
      case 'code':
        return (
          <code
            key={key}
            className="font-mono text-[0.85em] rounded bg-slate-200/75 dark:bg-slate-800 px-1.5 py-0.5 text-slate-900 dark:text-slate-100"
          >
            {tok.value}
          </code>
        );
      case 'math':
        return (
          <span
            key={key}
            className="font-mono text-[0.92em] rounded bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 text-blue-950 dark:text-blue-100"
          >
            {tok.value}
          </span>
        );
      default:
        return <React.Fragment key={key}>{tok.value}</React.Fragment>;
    }
  });
}

export const FormattedProse: React.FC<{ content: string; className?: string }> = ({
  content,
  className = '',
}) => {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let inMathBlock = false;
  let mathBuffer: string[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];

  const flushList = (keyIdx: number) => {
    if (!listItems.length || !listType) return;
    if (listType === 'ul') {
      blocks.push(
        <ul key={`ul-${keyIdx}`} className="list-disc pl-5 space-y-2">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item, `ul-${keyIdx}-${i}`)}
            </li>
          ))}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={`ol-${keyIdx}`} className="list-decimal pl-5 space-y-2">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item, `ol-${keyIdx}-${i}`)}
            </li>
          ))}
        </ol>
      );
    }
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();

    // Fenced code blocks ```
    if (line.startsWith('```')) {
      flushList(idx);
      if (inCodeBlock) {
        blocks.push(
          <pre
            key={`pre-${idx}`}
            className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-3.5 text-xs font-mono text-slate-900 dark:text-slate-100"
          >
            <code>{codeBuffer.join('\n')}</code>
          </pre>
        );
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      return;
    }
    if (inCodeBlock) {
      codeBuffer.push(rawLine);
      return;
    }

    // Multi-line display math blocks $$ ... $$ or \[ ... \]
    if (line === '$$' || line === '\\[') {
      flushList(idx);
      if (inMathBlock) {
        blocks.push(
          <div
            key={`math-${idx}`}
            className="overflow-x-auto rounded-xl border border-blue-200/70 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 font-mono text-sm text-blue-950 dark:text-blue-100"
          >
            {latexToReadableMath(mathBuffer.join(' '))}
          </div>
        );
        mathBuffer = [];
        inMathBlock = false;
      } else {
        inMathBlock = true;
      }
      return;
    }
    if (line === '\\]' && inMathBlock) {
      blocks.push(
        <div
          key={`math-${idx}`}
          className="overflow-x-auto rounded-xl border border-blue-200/70 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 font-mono text-sm text-blue-950 dark:text-blue-100"
        >
          {latexToReadableMath(mathBuffer.join(' '))}
        </div>
      );
      mathBuffer = [];
      inMathBlock = false;
      return;
    }
    if (inMathBlock) {
      mathBuffer.push(line);
      return;
    }

    // Single-line display math $$ ... $$ or \[ ... \]
    const singleDisplay = line.match(/^(?:\$\$(.+)\$\$|\\\[(.+)\\\])$/);
    if (singleDisplay) {
      flushList(idx);
      const expr = (singleDisplay[1] ?? singleDisplay[2] ?? '').trim();
      blocks.push(
        <div
          key={`math-${idx}`}
          className="overflow-x-auto rounded-xl border border-blue-200/70 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 font-mono text-sm text-blue-950 dark:text-blue-100"
        >
          {latexToReadableMath(expr)}
        </div>
      );
      return;
    }

    if (!line) {
      flushList(idx);
      return;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      blocks.push(
        <h4
          key={`h-${idx}`}
          className={
            level <= 2
              ? 'text-base font-bold text-slate-900 dark:text-white pt-2'
              : 'text-sm font-semibold text-slate-900 dark:text-white pt-1.5'
          }
        >
          {renderInline(text, `h-${idx}`)}
        </h4>
      );
      return;
    }

    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      if (listType === 'ol') flushList(idx);
      listType = 'ul';
      listItems.push(ulMatch[1]);
      return;
    }

    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (listType === 'ul') flushList(idx);
      listType = 'ol';
      listItems.push(olMatch[1]);
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInline(line, `p-${idx}`)}
      </p>
    );
  });

  flushList(lines.length);
  if (inMathBlock && mathBuffer.length > 0) {
    blocks.push(
      <div
        key="math-tail"
        className="overflow-x-auto rounded-xl border border-blue-200/70 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 font-mono text-sm text-blue-950 dark:text-blue-100"
      >
        {latexToReadableMath(mathBuffer.join(' '))}
      </div>
    );
  }
  if (inCodeBlock && codeBuffer.length > 0) {
    blocks.push(
      <pre
        key="pre-tail"
        className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-3.5 text-xs font-mono text-slate-900 dark:text-slate-100"
      >
        <code>{codeBuffer.join('\n')}</code>
      </pre>
    );
  }

  return (
    <div className={`space-y-3 text-sm text-slate-700 dark:text-slate-200 ${className}`}>
      {blocks}
    </div>
  );
};
