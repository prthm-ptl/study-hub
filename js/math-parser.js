/* LaTeX-lite math & matrix formatter */
function renderMathMatrices(html) {
  return html.replace(/\\begin\{[pbvBV]?matrix\}([\s\S]*?)\\end\{[pbvBV]?matrix\}/g, function (_, body) {
    var rows = body.trim().split(/\\\\/).map(function (rowStr) {
      var cells = rowStr.trim().split('&').map(function (c) {
        return '<span class="math-matrix-cell">' + formatMathTokens(c.trim()) + '</span>';
      }).join('');
      return '<span class="math-matrix-row">' + cells + '</span>';
    }).join('');
    return '<span class="math-matrix">' + rows + '</span>';
  });
}

function formatMathTokens(expr) {
  var s = renderMathMatrices(expr);
  s = s.replace(/\\bmod\b/g, ' mod ');
  s = s.replace(/\\pmod\{([^}]+)\}/g, ' (mod $1)');
  s = s.replace(/\\text\{([^}]+)\}/g, '$1');
  s = s.replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1 / $2)');
  s = s.replace(/\\sqrt\{([^}]+)\}/g, '√($1)');
  s = s.replace(/\\rightarrow|\\to\b/g, '→');
  s = s.replace(/\\leftarrow\b/g, '←');
  s = s.replace(/\\leftrightarrow\b/g, '↔');
  s = s.replace(/\\Rightarrow\b/g, '⇒');
  s = s.replace(/\\times\b/g, '×');
  s = s.replace(/\\cdot\b/g, '·');
  s = s.replace(/\\div\b/g, '÷');
  s = s.replace(/\\pm\b/g, '±');
  s = s.replace(/\\neq\b/g, '≠');
  s = s.replace(/\\leq\b/g, '≤');
  s = s.replace(/\\geq\b/g, '≥');
  s = s.replace(/\\approx\b/g, '≈');
  s = s.replace(/\\equiv\b/g, '≡');
  s = s.replace(/\\in\b/g, '∈');
  s = s.replace(/\\notin\b/g, '∉');
  s = s.replace(/\\subset\b/g, '⊂');
  s = s.replace(/\\subseteq\b/g, '⊆');
  s = s.replace(/\\cup\b/g, '∪');
  s = s.replace(/\\cap\b/g, '∩');
  s = s.replace(/\\parallel\b/g, '∥');
  s = s.replace(/\\oplus\b/g, '⊕');
  s = s.replace(/\\otimes\b/g, '⊗');
  s = s.replace(/\\dots|\\ldots|\\cdots\b/g, '…');
  s = s.replace(/\\infty\b/g, '∞');
  s = s.replace(/\\alpha\b/g, 'α').replace(/\\beta\b/g, 'β').replace(/\\gamma\b/g, 'γ').replace(/\\delta\b/g, 'δ');
  s = s.replace(/\\theta\b/g, 'θ').replace(/\\lambda\b/g, 'λ').replace(/\\mu\b/g, 'μ').replace(/\\pi\b/g, 'π').replace(/\\sigma\b/g, 'σ').replace(/\\phi\b/g, 'φ').replace(/\\omega\b/g, 'ω');
  s = s.replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>');
  s = s.replace(/\^([A-Za-z0-9+\-]+)/g, '<sup>$1</sup>');
  s = s.replace(/_\{([^}]+)\}/g, '<sub>$1</sub>');
  s = s.replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>');
  s = s.replace(/[{}]/g, '');
  return '<span class="math-expr">' + s + '</span>';
}

export { renderMathMatrices, formatMathTokens };
