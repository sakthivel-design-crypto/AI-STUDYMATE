/**
 * Pure, framework-free helpers for cleaning Gemini LaTeX formulas
 * and tokenizing Markdown inline syntax into safe typed tokens.
 */

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'boldItalic'; value: string }
  | { type: 'strike'; value: string }
  | { type: 'link'; value: string; href: string }
  | { type: 'code'; value: string }
  | { type: 'math'; value: string };

/** Only web/mail links from AI text become anchors; anything else stays text. */
export function safeLinkHref(raw: string): string | null {
  const href = raw.trim();
  return /^(https?:\/\/|mailto:)/i.test(href) ? href : null;
}

const SUB_MAP: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ',
  l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ',
  s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
};

const SUP_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  i: 'ⁱ', n: 'ⁿ', '+': '⁺', '-': '⁻', '=': '⁼',
  '(': '⁽', ')': '⁾',
};

function toMappedScript(str: string, map: Record<string, string>): string | null {
  let out = '';
  for (const ch of str) {
    if (!(ch in map)) return null;
    out += map[ch];
  }
  return out;
}

/**
 * Unwrap balanced braces for simple LaTeX commands like \frac{a}{b}, \sqrt{x}, \text{foo}.
 */
function replaceFrac(input: string): string {
  let result = input;
  let guard = 0;
  while (result.includes('\\frac{') && guard++ < 12) {
    const start = result.indexOf('\\frac{');
    let i = start + 6;
    let depth = 1;
    while (i < result.length && depth > 0) {
      if (result[i] === '{') depth++;
      else if (result[i] === '}') depth--;
      i++;
    }
    if (depth !== 0) break;
    const num = result.slice(start + 6, i - 1);
    if (result[i] !== '{') break;
    const denStart = i + 1;
    i = denStart;
    depth = 1;
    while (i < result.length && depth > 0) {
      if (result[i] === '{') depth++;
      else if (result[i] === '}') depth--;
      i++;
    }
    if (depth !== 0) break;
    const den = result.slice(denStart, i - 1);
    const numFmt = num.length > 1 && /[+\-]/.test(num) ? `(${num})` : num;
    const denFmt = den.length > 1 && /[+\-*/]/.test(den) ? `(${den})` : den;
    result = `${result.slice(0, start)}${numFmt} / ${denFmt}${result.slice(i)}`;
  }
  return result;
}

/**
 * Convert a raw LaTeX expression (without surrounding delimiters) into clean Unicode math text.
 */
export function latexToReadableMath(expr: string): string {
  let s = expr;

  // Handle \frac first (supports nested braces)
  s = replaceFrac(s);

  // Unwrap formatting wrappers repeatedly (e.g. \text{scaled}, \mathbf{X}, \mathrm{std})
  for (let i = 0; i < 4; i++) {
    s = s.replace(/\\(?:text|textrm|textbf|textit|mathrm|mathbf|mathit|operatorname|mbox)\{([^{}]*)\}/g, '$1');
    s = s.replace(/\\sqrt\{([^{}]*)\}/g, '√($1)');
    s = s.replace(/\\bar\{([^{}]*)\}/g, '$1̄');
    s = s.replace(/\\hat\{([^{}]*)\}/g, '$1̂');
  }

  // Sizing/spacing commands
  s = s.replace(/\\(?:left|right|big|Big|bigg|Bigg)\s*/g, '');
  s = s.replace(/\\[,;:!]/g, ' ');
  s = s.replace(/\\quad|\\qquad/g, '  ');
  s = s.replace(/\\\\/g, ' ; ');

  // Symbols & operators (longer names before shorter prefixes)
  const replacements: Array<[RegExp, string]> = [
    [/\\leftrightarrow/g, '↔'],
    [/\\rightarrow|\\to\b/g, '→'],
    [/\\leftarrow/g, '←'],
    [/\\Rightarrow|\\implies/g, '⇒'],
    [/\\Leftarrow/g, '⇐'],
    [/\\approx/g, '≈'],
    [/\\equiv/g, '≡'],
    [/\\neq|\\ne\b/g, '≠'],
    [/\\leq|\\le\b/g, '≤'],
    [/\\geq|\\ge\b/g, '≥'],
    [/\\times/g, '×'],
    [/\\div/g, '÷'],
    [/\\cdot/g, '·'],
    [/\\pm/g, '±'],
    [/\\mp/g, '∓'],
    [/\\infty/g, '∞'],
    [/\\sum/g, '∑'],
    [/\\prod/g, '∏'],
    [/\\int/g, '∫'],
    [/\\partial/g, '∂'],
    [/\\nabla/g, '∇'],
    [/\\propto/g, '∝'],
    [/\\notin/g, '∉'],
    [/\\in\b/g, '∈'],
    [/\\subseteq/g, '⊆'],
    [/\\subset/g, '⊂'],
    [/\\cup/g, '∪'],
    [/\\cap/g, '∩'],
    [/\\forall/g, '∀'],
    [/\\exists/g, '∃'],
    [/\\alpha/g, 'α'],
    [/\\beta/g, 'β'],
    [/\\gamma/g, 'γ'],
    [/\\Gamma/g, 'Γ'],
    [/\\delta/g, 'δ'],
    [/\\Delta/g, 'Δ'],
    [/\\epsilon|\\varepsilon/g, 'ε'],
    [/\\theta|\\vartheta/g, 'θ'],
    [/\\lambda/g, 'λ'],
    [/\\Lambda/g, 'Λ'],
    [/\\mu/g, 'μ'],
    [/\\pi/g, 'π'],
    [/\\rho/g, 'ρ'],
    [/\\sigma/g, 'σ'],
    [/\\Sigma/g, 'Σ'],
    [/\\tau/g, 'τ'],
    [/\\phi|\\varphi/g, 'φ'],
    [/\\omega/g, 'ω'],
    [/\\Omega/g, 'Ω'],
    [/\\log/g, 'log'],
    [/\\ln/g, 'ln'],
    [/\\sin/g, 'sin'],
    [/\\cos/g, 'cos'],
    [/\\tan/g, 'tan'],
    [/\\min/g, 'min'],
    [/\\max/g, 'max'],
    [/\\lim/g, 'lim'],
    [/\\avg/g, 'avg'],
    [/\\std/g, 'std'],
    [/\\mean/g, 'mean'],
    [/\\%/g, '%'],
  ];
  for (const [pattern, replacement] of replacements) {
    s = s.replace(pattern, replacement);
  }

  // Subscripts: x_{scaled} or x_2
  s = s.replace(/_\{([^{}]+)\}/g, (_m, inner: string) => {
    const clean = inner.trim();
    const mapped = toMappedScript(clean, SUB_MAP);
    return mapped ?? `_${clean}`;
  });
  s = s.replace(/_([0-9a-zA-Z])(?![a-zA-Z0-9])/g, (_m, ch: string) => SUB_MAP[ch] ?? `_${ch}`);

  // Superscripts: x^{2} or x^n
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, inner: string) => {
    const clean = inner.trim();
    const mapped = toMappedScript(clean, SUP_MAP);
    return mapped ?? `^(${clean})`;
  });
  s = s.replace(/\^([0-9in])(?![a-zA-Z0-9])/g, (_m, ch: string) => SUP_MAP[ch] ?? `^${ch}`);

  // Remove any remaining empty or stray LaTeX braces/backslashes before words
  s = s.replace(/\\([a-zA-Z]+)/g, '$1');
  s = s.replace(/\{([^{}]*)\}/g, '$1');
  s = s.replace(/\\\s*/g, '');
  s = s.replace(/\s+/g, ' ').trim();

  return s;
}

/**
 * Clean inline or standalone LaTeX commands even when Gemini omits `$` delimiters
 * (for example `x_\text{scaled} = ...` or `\( z = \frac{x - \mu}{\sigma} \)`).
 */
export function normalizeMathText(input: string): string {
  let s = input;
  // Display delimiters \[ ... \] and $$ ... $$
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_m, expr: string) => latexToReadableMath(expr));
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr: string) => latexToReadableMath(expr));
  // Inline delimiters \( ... \) and $ ... $
  s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_m, expr: string) => latexToReadableMath(expr));
  s = s.replace(/\$([^$\n]+?)\$/g, (_m, expr: string) => latexToReadableMath(expr));

  // Catch bare LaTeX commands outside delimiters (e.g. x_\text{scaled}, \frac{a}{b}, \alpha)
  if (/\\(?:frac|text|mathrm|mathbf|sqrt|alpha|beta|theta|sigma|mu|Delta|le|ge|times|cdot|sum|approx|neq|pm|infty|pi)/.test(s)) {
    s = latexToReadableMath(s);
  } else {
    // Still clean stray `_\text{...}` or `x_{min}` if present without backslash commands
    s = s.replace(/_\\?text\{([^{}]+)\}/g, (_m, inner: string) => toMappedScript(inner.trim(), SUB_MAP) ?? `_${inner.trim()}`);
  }
  return s;
}

/**
 * Tokenize a single line of text into safe inline formatting tokens
 * supporting: `code`, **bold**, ***boldItalic***, *italic*, _italic_, and inline LaTeX math.
 */
export function parseInlineTokens(rawLine: string): InlineToken[] {
  const tokens: InlineToken[] = [];

  // First isolate inline code, math delimiters, and markdown emphasis in order
  const pattern =
    /(`[^`\n]+`|!?\[[^\]\n]+\]\([^)\s]+\)|\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$|\*\*\*[^*\n]+?\*\*\*|\*\*[^*\n]+?\*\*|__[^_\n]+?__|~~[^~\n]+?~~|(?<!\*)\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)|(?<![\w\\])_(?!\s)([^_\n]+?)(?<!\s)_(?![\w\\]))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(rawLine)) !== null) {
    if (match.index > lastIndex) {
      const plain = normalizeMathText(rawLine.slice(lastIndex, match.index));
      if (plain) tokens.push({ type: 'text', value: plain });
    }

    const full = match[0];
    const linkMatch = full.match(/^(!?)\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (linkMatch) {
      // Images render as their alt text (no remote loads from AI text);
      // links only anchor for safe schemes, else just the label shows.
      const href = linkMatch[1] === '!' ? null : safeLinkHref(linkMatch[3]);
      if (href) tokens.push({ type: 'link', value: normalizeMathText(linkMatch[2]), href });
      else tokens.push({ type: 'text', value: normalizeMathText(linkMatch[2]) });
    } else if (full.startsWith('`') && full.endsWith('`')) {
      tokens.push({ type: 'code', value: full.slice(1, -1) });
    } else if (
      (full.startsWith('$$') && full.endsWith('$$')) ||
      (full.startsWith('\\[') && full.endsWith('\\]')) ||
      (full.startsWith('\\(') && full.endsWith('\\)')) ||
      (full.startsWith('$') && full.endsWith('$'))
    ) {
      const inner =
        full.startsWith('$$') || full.startsWith('\\[') || full.startsWith('\\(')
          ? full.slice(2, -2)
          : full.slice(1, -1);
      tokens.push({ type: 'math', value: latexToReadableMath(inner) });
    } else if (full.startsWith('***') && full.endsWith('***')) {
      tokens.push({ type: 'boldItalic', value: normalizeMathText(full.slice(3, -3)) });
    } else if (
      (full.startsWith('**') && full.endsWith('**')) ||
      (full.startsWith('__') && full.endsWith('__'))
    ) {
      tokens.push({ type: 'bold', value: normalizeMathText(full.slice(2, -2)) });
    } else if (full.startsWith('~~') && full.endsWith('~~')) {
      tokens.push({ type: 'strike', value: normalizeMathText(full.slice(2, -2)) });
    } else if (full.startsWith('*') && full.endsWith('*')) {
      tokens.push({ type: 'italic', value: normalizeMathText(full.slice(1, -1)) });
    } else if (full.startsWith('_') && full.endsWith('_')) {
      tokens.push({ type: 'italic', value: normalizeMathText(full.slice(1, -1)) });
    } else {
      tokens.push({ type: 'text', value: normalizeMathText(full) });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < rawLine.length) {
    const tail = normalizeMathText(rawLine.slice(lastIndex));
    if (tail) tokens.push({ type: 'text', value: tail });
  }

  return tokens;
}

/**
 * Strip Markdown syntax to clean plain text (for print/export/share where
 * formatted rendering is not available). Headings, emphasis, bullets,
 * links, tables and code fences lose their markers; the words stay.
 */
export function stripMarkdownToText(input: string): string {
  if (!input) return '';
  const out: string[] = [];
  let inFence = false;
  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      out.push(rawLine);
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) continue; // horizontal rule
    if (/^\|?[\s:|-]+\|?$/.test(line) && line.includes('-') && line.includes('|')) continue; // table separator
    let text = line
      .replace(/^#{1,6}\s+/, '')
      .replace(/^>\s?/, '')
      .replace(/^[-*•]\s+\[[ xX]\]\s+/, '• ')
      .replace(/^[-*•]\s+/, '• ')
      .replace(/^\d+[.)]\s+/, (m) => m);
    if (text.startsWith('|')) {
      text = text.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).join(' · ');
    }
    text = text
      .replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*\*|___)(.+?)\1/g, '$2')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/~~(.+?)~~/g, '$1')
      .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '$1')
      .replace(/(?<![\w\\])_([^_\n]+)_(?![\w\\])/g, '$1')
      .replace(/`([^`]+)`/g, '$1');
    out.push(normalizeMathText(text));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
