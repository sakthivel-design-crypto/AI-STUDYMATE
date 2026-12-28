import test from 'node:test';
import assert from 'node:assert/strict';
import { latexToReadableMath, normalizeMathText, parseInlineTokens } from './formatMath';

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
