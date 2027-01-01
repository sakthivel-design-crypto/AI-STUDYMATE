import test from 'node:test';
import assert from 'node:assert/strict';
import { latexToReadableMath, normalizeMathText, parseInlineTokens, safeLinkHref, stripMarkdownToText } from './formatMath';

test('parseInlineTokens renders bold, italic, boldItalic, code, and inline math cleanly', () => {
  const tokens = parseInlineTokens(
    'See ***important***, **bold term**, *Data-Analytics.pdf*, _note_, `x_scaled`, and $z = \\frac{x - \\mu}{\\sigma}$.'
  );
  assert.equal(tokens.some((t) => t.type === 'boldItalic' && t.value === 'important'), true);
  assert.equal(tokens.some((t) => t.type === 'bold' && t.value === 'bold term'), true);
  assert.equal(tokens.some((t) => t.type === 'italic' && t.value === 'Data-Analytics.pdf'), true);
  assert.equal(tokens.some((t) => t.type === 'italic' && t.value === 'note'), true);
  assert.equal(tokens.some((t) => t.type === 'code' && t.value === 'x_scaled'), true);
  const mathTok = tokens.find((t) => t.type === 'math');
  assert.ok(mathTok, 'expected inline math token');
  assert.equal(mathTok.value.includes('μ'), true);
  assert.equal(mathTok.value.includes('σ'), true);
  assert.equal(mathTok.value.includes('\\frac'), false);
  assert.equal(mathTok.value.includes('$'), false);
});

test('latexToReadableMath strips raw LaTeX commands and formats fractions, scripts, and symbols', () => {
  const minMax = latexToReadableMath('x_{\\text{scaled}} = \\frac{x - x_{\\text{min}}}{x_{\\text{max}} - x_{\\text{min}}}');
  assert.equal(minMax.includes('\\text'), false);
  assert.equal(minMax.includes('\\frac'), false);
  assert.equal(minMax.includes('{'), false);
  assert.equal(minMax.includes('}'), false);
  assert.equal(minMax, 'x_scaled = (x - xₘᵢₙ) / (xₘₐₓ - xₘᵢₙ)');

  const quad = latexToReadableMath('x^{2} + \\sqrt{y} \\ge 0 \\implies y \\neq -1');
  assert.equal(quad.includes('²'), true);
  assert.equal(quad.includes('√(y)'), true);
  assert.equal(quad.includes('≥'), true);
  assert.equal(quad.includes('⇒'), true);
  assert.equal(quad.includes('≠'), true);
});

test('normalizeMathText cleans bare LaTeX commands and delimited equations outside code', () => {
  const out = normalizeMathText('Formula: \\( E = mc^{2} \\) and x_\\text{scaled} \\approx 0.5');
  assert.equal(out.includes('\\('), false);
  assert.equal(out.includes('\\text'), false);
  assert.equal(out.includes('²'), true);
  assert.equal(out.includes('≈'), true);
});

test('parseInlineTokens handles __bold__, ~~strike~~ and safe links only', () => {
  const tokens = parseInlineTokens(
    'A __strong__ and ~~old~~ and [site](https://example.com) and [evil](javascript:alert(1)) and ![diagram](https://x/y.png)'
  );
  assert.ok(tokens.some((t) => t.type === 'bold' && t.value === 'strong'));
  assert.ok(tokens.some((t) => t.type === 'strike' && t.value === 'old'));
  const link = tokens.find((t) => t.type === 'link');
  assert.deepEqual(link, { type: 'link', value: 'site', href: 'https://example.com' });
  // Unsafe scheme / image: label text only, never an anchor or remote load.
  assert.equal(tokens.filter((t) => t.type === 'link').length, 1);
  assert.ok(tokens.some((t) => t.type === 'text' && t.value === 'evil'));
  assert.ok(tokens.some((t) => t.type === 'text' && t.value === 'diagram'));
  assert.equal(safeLinkHref('mailto:a@b.com'), 'mailto:a@b.com');
  assert.equal(safeLinkHref('data:text/html,x'), null);
});

test('stripMarkdownToText removes raw markdown markers, keeps the words', () => {
  const md = [
    '### Your **Black Panther** tips',
    '',
    '- Revise **Maths** daily',
    '- [x] Done topic',
    '1. First __step__ with `code`',
    '> Remember *this*',
    '| Subject | Hours |',
    '|---|---|',
    '| Maths | 2 |',
    '---',
    'See [notes](https://example.com)',
  ].join('\n');
  const out = stripMarkdownToText(md);
  assert.equal(out.includes('#'), false);
  assert.equal(out.includes('**'), false);
  assert.equal(out.includes('__'), false);
  assert.equal(out.includes('`'), false);
  assert.ok(out.includes('Your Black Panther tips'));
  assert.ok(out.includes('• Revise Maths daily'));
  assert.ok(out.includes('• Done topic'));
  assert.ok(out.includes('Maths · 2'));
  assert.ok(out.includes('See notes'));
  assert.equal(stripMarkdownToText(''), '');
});
