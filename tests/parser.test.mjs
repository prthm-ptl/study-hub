import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  escapeHtml,
  formatInlineMarkdown,
  formatRichText,
  highlightCodeSyntax
} from '../js/markdown-parser.js';
import {
  formatMathTokens,
  renderMathMatrices
} from '../js/math-parser.js';

describe('escapeHtml', () => {
  it('escapes HTML special characters', () => {
    assert.equal(
      escapeHtml(`<div class="a" data-x='b'>&</div>`),
      '&lt;div class=&quot;a&quot; data-x=&#39;b&#39;&gt;&amp;&lt;/div&gt;'
    );
  });

  it('neutralizes script tags and inline event handlers', () => {
    const out = escapeHtml('<script>alert(1)</script><img src=x onerror=alert(1)>');
    assert.doesNotMatch(out, /<script/i);
    assert.doesNotMatch(out, /<img/i);
    assert.ok(out.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;'));
  });
});

describe('formatInlineMarkdown', () => {
  it('renders bold text and inline code', () => {
    assert.equal(formatInlineMarkdown('**bold** text'), '<strong>bold</strong> text');
    assert.equal(
      formatInlineMarkdown('use `let x = 1` here'),
      'use <code class="inline-code">let x = 1</code> here'
    );
  });

  it('preserves nested bold + inline code', () => {
    const out = formatInlineMarkdown('**Big-O (`O(n)`)** bound');
    assert.equal(
      out,
      '<strong>Big-O (<code class="inline-code">O(n)</code>)</strong> bound'
    );
  });

  it('keeps markdown and math literal inside inline code', () => {
    const out = formatInlineMarkdown('write `$x^2$` and `**raw**` literally');
    assert.equal(
      out,
      'write <code class="inline-code">$x^2$</code> and <code class="inline-code">**raw**</code> literally'
    );
    assert.doesNotMatch(out, /math-expr/);
    assert.doesNotMatch(out, /<strong>/);
  });

  it('handles inline and display math delimiters', () => {
    const inlineOut = formatInlineMarkdown('complexity is $O(n^2)$');
    assert.ok(inlineOut.includes('<span class="math-expr">O(n<sup>2</sup>)</span>'));

    const blockOut = formatInlineMarkdown('sum $$a_1 + b_2$$ end');
    assert.ok(blockOut.includes('<span class="math-expr">a<sub>1</sub> + b<sub>2</sub></span>'));
  });

  it('does not swallow text on unbalanced $ delimiters', () => {
    const out = formatInlineMarkdown('Cost is $5 only and still **bold**');
    assert.ok(out.includes('$5 only'));
    assert.ok(out.includes('<strong>bold</strong>'));
    assert.doesNotMatch(out, /math-expr/);
  });

  it('auto-bolds short lead-in labels before colons', () => {
    const out = formatInlineMarkdown('Step 1 (Init): start the loop');
    assert.equal(out, '<strong>Step 1 (Init):</strong> start the loop');
  });

  it('escapes XSS-style payloads across plain, bold, code, and math contexts', () => {
    const payload = '<script>alert(1)</script> **<img src=x onerror=alert(2)>** `<svg onload=alert(3)>` $<img src=x onerror=alert(4)>$';
    const out = formatInlineMarkdown(payload);
    assert.doesNotMatch(out, /<script/i);
    assert.doesNotMatch(out, /<img/i);
    assert.doesNotMatch(out, /<svg/i);
    assert.ok(out.includes('&lt;script&gt;'));
  });
});

describe('formatMathTokens & renderMathMatrices', () => {
  it('converts common LaTeX-lite tokens, fractions, superscripts, and subscripts', () => {
    const out = formatMathTokens('\\frac{a}{b} + x^{n+1} + y_0 \\leq \\infty');
    assert.ok(out.includes('(a / b)'));
    assert.ok(out.includes('x<sup>n+1</sup>'));
    assert.ok(out.includes('y<sub>0</sub>'));
    assert.ok(out.includes('≤'));
    assert.ok(out.includes('∞'));
  });

  it('converts Greek letters and operators', () => {
    const out = formatMathTokens('\\alpha \\rightarrow \\beta \\bmod n');
    assert.ok(out.includes('α'));
    assert.ok(out.includes('→'));
    assert.ok(out.includes('β'));
    assert.ok(out.includes('mod'));
  });

  it('renders matrix environments into structured rows and cells', () => {
    const out = renderMathMatrices('\\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}');
    assert.ok(out.includes('<span class="math-matrix">'));
    assert.equal((out.match(/class="math-matrix-row"/g) || []).length, 2);
    assert.equal((out.match(/class="math-matrix-cell"/g) || []).length, 4);
    assert.ok(out.includes('1') && out.includes('4'));
  });
});

describe('highlightCodeSyntax & fenced code blocks', () => {
  it('leaves plain text / output blocks unhighlighted', () => {
    const escaped = escapeHtml('const x = 42; // comment');
    assert.equal(highlightCodeSyntax(escaped, ''), escaped);
    assert.equal(highlightCodeSyntax(escaped, 'text'), escaped);
    assert.equal(highlightCodeSyntax(escaped, 'output'), escaped);
  });

  it('highlights keywords, types, strings, comments, annotations, and numbers', () => {
    const raw = '@Override\npublic int sum(int n) {\n  // add\n  String s = "ok";\n  return n + 1;\n}';
    const out = highlightCodeSyntax(escapeHtml(raw), 'java');
    assert.ok(out.includes('<span class="tok-ann">@Override</span>'));
    assert.ok(out.includes('<span class="tok-kw">public</span>'));
    assert.ok(out.includes('<span class="tok-type">int</span>'));
    assert.ok(out.includes('<span class="tok-type">String</span>'));
    assert.ok(out.includes('<span class="tok-str">&quot;ok&quot;</span>'));
    assert.ok(out.includes('<span class="tok-com">// add</span>'));
    assert.ok(out.includes('<span class="tok-num">1</span>'));
  });

  it('keeps math and HTML escaped inside fenced code blocks in formatRichText', () => {
    const md = '```js\nconst price = "$5 + $x^2$";\nconst tag = "<script>alert(1)</script>";\n```';
    const out = formatRichText(md);
    assert.ok(out.includes('code-block-wrap'));
    assert.doesNotMatch(out, /math-expr/);
    assert.doesNotMatch(out, /<script/i);
    assert.ok(out.includes('<span class="tok-str">&quot;&lt;script&gt;alert(1)&lt;/script&gt;&quot;</span>'));
  });
});

describe('parser edge-case hardening', () => {
  it('leaves literal @@TOK0@@ text untouched (no sentinel collision)', () => {
    const out = formatInlineMarkdown('Use `code` and literal @@TOK0@@ here');
    assert.ok(out.includes('<code class="inline-code">code</code>'));
    assert.ok(out.includes('@@TOK0@@'));
  });

  it('treats escaped \\$ as literal dollar signs without opening math mode', () => {
    const out = formatInlineMarkdown('Range is \\$5 to \\$10 today');
    assert.equal(out, 'Range is $5 to $10 today');
    assert.doesNotMatch(out, /math-expr/);
  });

  it('leaves unclosed bold markers intact and allows single * inside bold', () => {
    assert.equal(formatInlineMarkdown('This is **unclosed bold'), 'This is **unclosed bold');
    assert.equal(formatInlineMarkdown('**a * b** product'), '<strong>a * b</strong> product');
  });

  it('highlights strings containing HTML entities (&lt;, &gt;, &amp;) as a single string token', () => {
    const out = highlightCodeSyntax(escapeHtml('const q = "a < b && c > 0";'), 'js');
    assert.ok(out.includes('<span class="tok-str">&quot;a &lt; b &amp;&amp; c &gt; 0&quot;</span>'));
    assert.doesNotMatch(out, /tok-num/);
  });
});
