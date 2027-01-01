import React from 'react';
import { latexToReadableMath, parseInlineTokens } from '../utils/formatMath';

/**
 * XSS-safe Markdown renderer for AI text (Black Panther replies, tips,
 * summaries, answers). Builds React nodes from typed tokens only — never
 * dangerouslySetInnerHTML — so raw HTML in AI output shows as plain text.
 * Handles headings, bold/italic/strike, safe links, bullets/numbered/
 * checklist items, blockquotes, tables, code fences, rules and LaTeX math.
 */

function renderInline(line: string, keyPrefix: string, inherit = false): React.ReactNode[] {
  const strong = inherit ? 'font-bold' : 'font-semibold text-slate-900 dark:text-white';
  const em = inherit ? 'italic' : 'italic text-slate-800 dark:text-slate-100';
  return parseInlineTokens(line).map((tok, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (tok.type) {
      case 'bold':
        return <strong key={key} className={strong}>{tok.value}</strong>;
      case 'italic':
        return <em key={key} className={em}>{tok.value}</em>;
      case 'boldItalic':
        return <strong key={key} className={`${strong} italic`}>{tok.value}</strong>;
      case 'strike':
        return <s key={key} className="opacity-75">{tok.value}</s>;
      case 'link':
        return (
          <a
            key={key}
            href={tok.href}
            target="_blank"
            rel="noreferrer noopener"
            className="font-semibold underline decoration-2 underline-offset-2 theme-accent-text break-words"
          >
            {tok.value}
          </a>
        );
      case 'code':
        return (
          <code
            key={key}
            className={`font-mono text-[0.85em] rounded px-1.5 py-0.5 ${inherit ? 'bg-black/15' : 'bg-slate-200/75 dark:bg-slate-800 text-slate-900 dark:text-slate-100'}`}
          >
            {tok.value}
          </code>
        );
      case 'math':
        return (
          <span
            key={key}
            className={`font-mono text-[0.92em] rounded px-1.5 py-0.5 ${inherit ? 'bg-black/15' : 'bg-[color:var(--accent-soft)] theme-accent-text'}`}
          >
            {tok.value}
          </span>
        );
      default:
        return <React.Fragment key={key}>{tok.value}</React.Fragment>;
    }
  });
}

/** Inline-only formatting for short AI strings inside existing layouts. */
export const InlineFormatted: React.FC<{ content: string }> = ({ content }) => (
  <>{renderInline(content ?? '', 'inline', true)}</>
);

interface ListItem {
  text: string;
  checked?: boolean;
}

export const FormattedProse: React.FC<{
  content: string;
  className?: string;
  /** Smaller, tighter type for cards/tips/feedback. */
  compact?: boolean;
}> = ({ content, className = '', compact = false }) => {
  const lines = (content ?? '').split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: ListItem[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let inMathBlock = false;
  let mathBuffer: string[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];
  let tableRows: string[][] = [];

  const flushList = (keyIdx: number) => {
    if (!listItems.length || !listType) return;
    const items = listItems;
    if (listType === 'ul') {
      blocks.push(
        <ul key={`ul-${keyIdx}`} className={compact ? 'space-y-1.5' : 'space-y-2'}>
          {items.map((item, i) => (
            <li key={i} className="flex gap-2 leading-relaxed">
              {item.checked === undefined ? (
                <span aria-hidden="true" className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--accent)]" />
              ) : (
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${item.checked ? 'border-transparent bg-[color:var(--accent)] text-white' : 'border-slate-300 dark:border-slate-600 text-transparent'}`}
                >
                  ✓
                </span>
              )}
              <span className={`min-w-0 ${item.checked ? 'line-through opacity-70' : ''}`}>
                {renderInline(item.text, `ul-${keyIdx}-${i}`)}
              </span>
            </li>
          ))}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={`ol-${keyIdx}`} className={`list-decimal pl-5 marker:font-bold marker:text-[color:var(--accent)] ${compact ? 'space-y-1.5' : 'space-y-2'}`}>
          {items.map((item, i) => (
            <li key={i} className="leading-relaxed pl-1">
              {renderInline(item.text, `ol-${keyIdx}-${i}`)}
            </li>
          ))}
        </ol>
      );
    }
    listItems = [];
    listType = null;
  };

  const flushTable = (keyIdx: number) => {
    if (!tableRows.length) return;
    const [head, ...body] = tableRows;
    blocks.push(
      <div key={`tbl-${keyIdx}`} className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full border-collapse text-left text-[0.92em]">
          <thead>
            <tr className="bg-[color:var(--accent-soft)]">
              {head.map((cell, i) => (
                <th key={i} className="px-3 py-2 font-display font-bold text-slate-900 dark:text-white">
                  {renderInline(cell, `th-${keyIdx}-${i}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, r) => (
              <tr key={r} className="border-t border-slate-100 dark:border-slate-800">
                {row.map((cell, i) => (
                  <td key={i} className="px-3 py-2 align-top">
                    {renderInline(cell, `td-${keyIdx}-${r}-${i}`)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableRows = [];
  };

  const flushAll = (keyIdx: number) => {
    flushList(keyIdx);
    flushTable(keyIdx);
  };

  const pushMath = (key: string, expr: string) => {
    blocks.push(
      <div
        key={key}
        className="overflow-x-auto rounded-xl border border-[color:var(--accent)] dark:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:var(--accent-soft)] px-4 py-3 font-mono text-sm theme-accent-text"
      >
        {latexToReadableMath(expr)}
      </div>
    );
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();

    if (line.startsWith('```')) {
      flushAll(idx);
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

    if (line === '$$' || line === '\\[') {
      flushAll(idx);
      if (inMathBlock) {
        pushMath(`math-${idx}`, mathBuffer.join(' '));
        mathBuffer = [];
        inMathBlock = false;
      } else {
        inMathBlock = true;
      }
      return;
    }
    if (line === '\\]' && inMathBlock) {
      pushMath(`math-${idx}`, mathBuffer.join(' '));
      mathBuffer = [];
      inMathBlock = false;
      return;
    }
    if (inMathBlock) {
      mathBuffer.push(line);
      return;
    }
    const singleDisplay = line.match(/^(?:\$\$(.+)\$\$|\\\[(.+)\\\])$/);
    if (singleDisplay) {
      flushAll(idx);
      pushMath(`math-${idx}`, (singleDisplay[1] ?? singleDisplay[2] ?? '').trim());
      return;
    }

    if (!line) {
      flushAll(idx);
      return;
    }

    // Markdown table rows: | a | b | with a |---|---| separator row.
    if (line.startsWith('|') && line.endsWith('|') && line.length > 2) {
      const cells = line.slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) return; // separator
      flushList(idx);
      tableRows.push(cells);
      return;
    }
    flushTable(idx);

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushList(idx);
      blocks.push(<hr key={`hr-${idx}`} className="border-slate-200 dark:border-slate-700" />);
      return;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      blocks.push(
        <h4
          key={`h-${idx}`}
          className={`font-display font-bold text-slate-900 dark:text-white ${
            level <= 2
              ? compact ? 'text-sm pt-1.5' : 'text-base pt-2'
              : compact ? 'text-[13px] pt-1' : 'text-sm pt-1.5'
          }`}
        >
          {renderInline(headingMatch[2], `h-${idx}`)}
        </h4>
      );
      return;
    }

    const quoteMatch = line.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushList(idx);
      blocks.push(
        <blockquote
          key={`q-${idx}`}
          className="border-l-4 border-[color:var(--accent)] bg-[color:var(--accent-soft)] rounded-r-xl px-3.5 py-2 leading-relaxed italic"
        >
          {renderInline(quoteMatch[1], `q-${idx}`)}
        </blockquote>
      );
      return;
    }

    const checkMatch = line.match(/^[-*•]\s+\[([ xX])\]\s+(.+)$/);
    if (checkMatch) {
      if (listType === 'ol') flushList(idx);
      listType = 'ul';
      listItems.push({ text: checkMatch[2], checked: checkMatch[1].toLowerCase() === 'x' });
      return;
    }
    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      if (listType === 'ol') flushList(idx);
      listType = 'ul';
      listItems.push({ text: ulMatch[1] });
      return;
    }
    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (listType === 'ul') flushList(idx);
      listType = 'ol';
      listItems.push({ text: olMatch[1] });
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInline(line, `p-${idx}`)}
      </p>
    );
  });

  flushAll(lines.length);
  if (inMathBlock && mathBuffer.length > 0) pushMath('math-tail', mathBuffer.join(' '));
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
    <div
      className={`${compact ? 'space-y-2 text-[13px]' : 'space-y-3 text-sm'} break-words text-slate-700 dark:text-slate-200 ${className}`}
    >
      {blocks}
    </div>
  );
};
