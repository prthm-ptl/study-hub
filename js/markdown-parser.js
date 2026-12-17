/* HTML escaping, inline markdown, code syntax highlighting, rich text, Mermaid & AI block parsers */
import { formatMathTokens } from './math-parser.js';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(rawText) {
  var escaped = escapeHtml(rawText).replace(/\x00/g, '');
  var tokens = [];
  function stash(html) {
    var idx = tokens.length;
    tokens.push(html);
    return '\x00TOK' + idx + '\x00';
  }
  // Protect inline code first (keeps $, *, and \$ literal inside code spans)
  escaped = escaped.replace(/`([^`]+)`/g, function (_, code) {
    return stash('<code class="inline-code">' + code + '</code>');
  });
  // Protect escaped dollar signs (\$) so they never open math mode
  escaped = escaped.replace(/\\\$/g, function () {
    return stash('$');
  });
  // Protect and render LaTeX math ($...$ or $$...$$)
  escaped = escaped.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, function (_, blockMath, inlineMath) {
    return stash(formatMathTokens(blockMath !== undefined ? blockMath : inlineMath));
  });
  // Bold formatting (**text**), allowing single * inside without crossing separate ** spans
  escaped = escaped.replace(/\*\*((?:(?!\*\*).)+?)\*\*/g, '<strong>$1</strong>');
  // Auto-bold lead-in terms before colons (e.g., "Step 1 (Name): explanation")
  if (!/^<strong>/.test(escaped)) {
    escaped = escaped.replace(/^([A-Za-z0-9][A-Za-z0-9\s/()&+'.,-]{1,60}:)(?=\s|$)/, '<strong>$1</strong>');
  }
  escaped = escaped.replace(/\x00TOK(\d+)\x00/g, function (match, i) {
    var n = Number(i);
    return n >= 0 && n < tokens.length ? tokens[n] : match;
  });
  return escaped;
}

function highlightCodeSyntax(escapedCode, lang) {
  var l = (lang || '').toLowerCase();
  if (!l || l === 'text' || l === 'txt' || l === 'plaintext' || l === 'output') {
    return escapedCode;
  }
  var stash = [];
  function put(html) {
    var id = stash.length;
    stash.push(html);
    return '\x00HL' + id + '\x00';
  }
  var out = escapedCode;
  // 1. Comments (//..., /*...*/, #..., --...)
  out = out.replace(/(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*|--[^\n]*)/g, function (m) {
    return put('<span class="tok-com">' + m + '</span>');
  });
  // 2. Strings ("..." and '...')
  out = out.replace(/(&quot;(?:\\.|(?!&quot;)[^\n])*?&quot;|&#39;(?:\\.|(?!&#39;)[^\n])*?&#39;)/g, function (m) {
    return put('<span class="tok-str">' + m + '</span>');
  });
  // 3. Annotations (@Override, etc.)
  out = out.replace(/(@[A-Za-z_]\w*)/g, function (m) {
    return put('<span class="tok-ann">' + m + '</span>');
  });
  // 4. Language keywords
  out = out.replace(/\b(public|private|protected|class|interface|extends|implements|static|final|void|abstract|synchronized|volatile|transient|native|package|import|new|return|if|else|for|while|do|switch|case|default|break|continue|try|catch|finally|throw|throws|this|super|instanceof|enum|true|false|null|def|elif|from|as|with|yield|lambda|pass|raise|except|async|await|const|let|var|function|SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|DROP|ALTER|AND|OR|NOT|JOIN|ON|GROUP|BY|ORDER)\b/g, function (m) {
    return put('<span class="tok-kw">' + m + '</span>');
  });
  // 5. Built-in / common types
  out = out.replace(/\b(int|double|float|long|short|byte|char|boolean|String|Integer|Double|Float|Boolean|Character|Object|System|Thread|Runnable|Exception|RuntimeException|IOException|ArithmeticException|ArrayIndexOutOfBoundsException|FileReader|FileWriter|BufferedReader|InputStreamReader|Scanner|ArrayList|HashMap|List|Map|Set|Math|Date)\b/g, function (m) {
    return put('<span class="tok-type">' + m + '</span>');
  });
  // 6. Numbers
  out = out.replace(/\b(\d+(?:\.\d+)?)\b/g, function (m) {
    return put('<span class="tok-num">' + m + '</span>');
  });
  return out.replace(/\x00HL(\d+)\x00/g, function (_, idx) {
    return stash[Number(idx)];
  });
}

function stripLeadingIndentation(codeStr) {
  var lines = codeStr.replace(/^\n+|\n+$/g, '').split('\n');
  var minIndent = Infinity;
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].trim().length > 0) {
      var match = lines[i].match(/^[ \t]*/);
      if (match && match[0].length < minIndent) {
        minIndent = match[0].length;
      }
    }
  }
  if (minIndent > 0 && minIndent !== Infinity) {
    return lines.map(function (line) {
      return line.slice(minIndent);
    }).join('\n');
  }
  return lines.join('\n');
}

function formatRichText(text) {
  if (!text) return '';
  var segments = String(text).split(/(```[\s\S]*?```)/g);
  var htmlParts = [];

  for (var i = 0; i < segments.length; i++) {
    var seg = segments[i];
    if (!seg) continue;

    if (seg.indexOf('```') === 0 && seg.lastIndexOf('```') > 0) {
      var inner = seg.slice(3, -3);
      var firstBreak = inner.indexOf('\n');
      var lang = 'code';
      var codeBody = inner;
      if (firstBreak !== -1) {
        var possibleLang = inner.slice(0, firstBreak).trim();
        if (/^[a-zA-Z0-9_+#.-]{1,20}$/.test(possibleLang)) {
          lang = possibleLang;
          codeBody = inner.slice(firstBreak + 1);
        }
      }
      codeBody = stripLeadingIndentation(codeBody);
      if (lang.toLowerCase() === 'mermaid') {
        var mermaidId = 'mmd_' + Math.random().toString(36).slice(2, 9);
        htmlParts.push(
          '<div class="mermaid-diagram-wrap">' +
            '<div class="mermaid" id="' + mermaidId + '">' + escapeHtml(codeBody) + '</div>' +
          '</div>'
        );
      } else {
        var highlightedCode = highlightCodeSyntax(escapeHtml(codeBody), lang);
        htmlParts.push(
          '<div class="code-block-wrap">' +
            '<div class="code-block-header">' +
              '<span>' + escapeHtml(lang) + '</span>' +
              '<button type="button" class="code-copy-btn">Copy Code</button>' +
            '</div>' +
            '<pre><code>' + highlightedCode + '</code></pre>' +
          '</div>'
        );
      }
    } else {
      var lines = seg.split(/\r?\n/);
      var listStack = [];
      var paraBuffer = [];

      function closeListsTo(targetIndent) {
        while (listStack.length > 0 && listStack[listStack.length - 1].indent > targetIndent) {
          var closed = listStack.pop();
          htmlParts.push('</li></ul>');
          if (listStack.length > 0) {
            listStack[listStack.length - 1].liOpen = true;
          }
        }
      }

      function closeAllLists() {
        while (listStack.length > 0) {
          listStack.pop();
          htmlParts.push('</li></ul>');
        }
      }

      function flushParagraph() {
        if (paraBuffer.length > 0) {
          htmlParts.push('<p>' + formatInlineMarkdown(paraBuffer.join(' ')) + '</p>');
          paraBuffer = [];
        }
      }

      for (var j = 0; j < lines.length; j++) {
        var rawLine = lines[j];
        var trimmed = rawLine.trim();
        if (!trimmed) {
          flushParagraph();
          continue;
        }
        if (trimmed.indexOf('|') === 0 && j + 1 < lines.length && /^\|[\s:-]+\|/.test(lines[j + 1].trim())) {
          flushParagraph();
          closeAllLists();
          var parseRow = function (r) {
            return r.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
          };
          var headers = parseRow(trimmed);
          j += 2;
          var bodyRows = [];
          while (j < lines.length && lines[j].trim().indexOf('|') === 0) {
            bodyRows.push(parseRow(lines[j]));
            j++;
          }
          j--;
          var theadHtml = '<thead><tr>' + headers.map(function (h) {
            return '<th>' + formatInlineMarkdown(h) + '</th>';
          }).join('') + '</tr></thead>';
          var tbodyHtml = '<tbody>' + bodyRows.map(function (row) {
            return '<tr>' + headers.map(function (_, colIdx) {
              return '<td>' + formatInlineMarkdown(row[colIdx] || '') + '</td>';
            }).join('') + '</tr>';
          }).join('') + '</tbody>';
          htmlParts.push('<div class="table-wrap"><table class="rich-table">' + theadHtml + tbodyHtml + '</table></div>');
          continue;
        }
        var bulletMatch = rawLine.match(/^(\s*)(?:[-*•]|\d+[.)])\s+(.*)$/);
        if (bulletMatch) {
          flushParagraph();
          var indent = bulletMatch[1].replace(/\t/g, '    ').length;
          var itemText = bulletMatch[2];

          if (listStack.length === 0) {
            listStack.push({ indent: indent, liOpen: true });
            htmlParts.push('<ul class="rich-list"><li>' + formatInlineMarkdown(itemText));
          } else {
            var top = listStack[listStack.length - 1];
            if (indent > top.indent) {
              var prevStart = htmlParts.length - 1;
              if (htmlParts[prevStart] && htmlParts[prevStart].indexOf('<li>') === 0) {
                htmlParts[prevStart] = htmlParts[prevStart].replace(/^<li>/, '<li class="has-sub">');
              }
              listStack.push({ indent: indent, liOpen: true });
              htmlParts.push('<ul class="sub-list"><li>' + formatInlineMarkdown(itemText));
            } else {
              if (indent < top.indent) {
                closeListsTo(indent);
              }
              if (listStack.length > 0) {
                htmlParts.push('</li><li>' + formatInlineMarkdown(itemText));
              } else {
                listStack.push({ indent: indent, liOpen: true });
                htmlParts.push('<ul class="rich-list"><li>' + formatInlineMarkdown(itemText));
              }
            }
          }
        } else {
          closeAllLists();
          paraBuffer.push(trimmed);
        }
      }
      flushParagraph();
      closeAllLists();
    }
  }

  return htmlParts.join('');
}

var mermaidLoadState = { loading: false, callbacks: [] };
function loadMermaidAndRun(cb) {
  if (window.mermaid) { cb(); return; }
  mermaidLoadState.callbacks.push(cb);
  if (mermaidLoadState.loading) return;
  mermaidLoadState.loading = true;
  var s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js';
  s.async = true;
  s.setAttribute('data-mermaid-lazy', 'true');
  s.onload = function () {
    mermaidLoadState.loading = false;
    var cbs = mermaidLoadState.callbacks.slice();
    mermaidLoadState.callbacks = [];
    for (var i = 0; i < cbs.length; i++) cbs[i]();
  };
  s.onerror = function () {
    mermaidLoadState.loading = false;
    mermaidLoadState.callbacks = [];
  };
  document.head.appendChild(s);
}

function renderMermaidDiagrams(container) {
  if (!container) return;
  var nodes = container.querySelectorAll('.mermaid:not([data-processed="true"])');
  if (!nodes.length) return;
  loadMermaidAndRun(function () {
    try {
      var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      window.mermaid.initialize({
        startOnLoad: false,
        theme: isDark ? 'dark' : 'default',
        securityLevel: 'strict'
      });
      window.mermaid.run({ nodes: nodes });
    } catch (err) {
      // Keep readable diagram source if Mermaid fails
    }
  });
}

function extractNeededFigures(text) {
  var needed = [];
  var clean = String(text || '').replace(/\[FIGURE_NEEDED:\s*([^\]]+)\]/gi, function (_, desc) {
    var d = desc.trim();
    if (d) needed.push(d);
    return '';
  });
  return {
    cleanText: clean.replace(/\n{3,}/g, '\n\n').trim(),
    neededFigures: needed
  };
}

function parseQaBlocks(rawText) {
  var blocks = String(rawText)
    .replace(/\r\n/g, '\n')
    .split(/\n(?=(?:Q(?:uestion)?\s*\d*\s*[:.)-]))/i)
    .map(function (b) { return b.trim(); })
    .filter(Boolean);

  var items = [];
  for (var i = 0; i < blocks.length; i++) {
    var block = blocks[i];

    // Check if this Q block is actually an inline MCQ (contains A), B), C) options & Answer:)
    var hasMcqOptions = /\n\s*(?:\([A-Fa-f]\)|[A-Fa-f][).:])\s+/i.test(block) &&
                        /\n\s*(?:Ans(?:wer)?|Correct(?:\s*Answer)?)\s*[:.-]\s*/i.test(block);
    if (hasMcqOptions) {
      var parsedInlineMcqs = parseMcqBlocks(block);
      if (parsedInlineMcqs.length > 0) {
        for (var m = 0; m < parsedInlineMcqs.length; m++) {
          var im = parsedInlineMcqs[m];
          im.type = 'mcq';
          im.figures = [];
          im.neededFigures = [];
          items.push(im);
        }
        continue;
      }
    }

    var ansMatch = block.match(/\n\s*(?:Ans(?:wer)?|Sol(?:ution)?)\s*[:.-]\s*/i);
    var qText = '';
    var aText = '';

    if (ansMatch) {
      var idx = block.indexOf(ansMatch[0]);
      qText = block.slice(0, idx);
      aText = block.slice(idx + ansMatch[0].length);
    } else {
      var firstNl = block.indexOf('\n');
      if (firstNl !== -1) {
        qText = block.slice(0, firstNl);
        aText = block.slice(firstNl + 1);
      } else {
        qText = block;
        aText = 'Refer to lecture notes.';
      }
    }

    qText = qText.replace(/^Q(?:uestion)?\s*\d*\s*[:.)-]\s*/i, '').trim();
    var figInfo = extractNeededFigures(aText);
    aText = figInfo.cleanText;

    if (qText) {
      items.push({
        id: 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        type: 'qa',
        question: qText,
        answer: aText || 'Refer to lecture notes.',
        figures: [],
        neededFigures: figInfo.neededFigures
      });
    }
  }
  return items;
}

function parseMcqBlocks(rawText) {
  var blocks = String(rawText)
    .replace(/\r\n/g, '\n')
    .split(/\n(?=(?:Q(?:uestion)?\s*\d+\s*[:.)-]|\d+\s*[.)-]\s+))/i)
    .map(function (b) { return b.trim(); })
    .filter(Boolean);

  var mcqs = [];
  for (var i = 0; i < blocks.length; i++) {
    var lines = blocks[i].split('\n');
    var qLines = [];
    var options = [];
    var correctLetter = '';
    var explanation = '';
    var mode = 'q';

    for (var j = 0; j < lines.length; j++) {
      var line = lines[j].trim();
      if (!line) continue;

      var ansMatch = line.match(/^(?:Ans(?:wer)?|Correct(?:\s*Answer)?)\s*[:.-]\s*\(?([A-Fa-f])\)?/i);
      var expMatch = line.match(/^(?:Exp(?:lanation)?|Reason)\s*[:.-]\s*(.*)$/i);
      var optMatch = line.match(/^(?:\(([A-Fa-f])\)|([A-Fa-f])[).:])\s+(.*)$/);

      if (ansMatch) {
        correctLetter = ansMatch[1].toUpperCase();
        mode = 'after';
      } else if (expMatch) {
        explanation = expMatch[1].trim();
        mode = 'exp';
      } else if (optMatch && mode !== 'exp') {
        options.push(optMatch[3].trim());
        mode = 'opt';
      } else {
        if (mode === 'q') qLines.push(line);
        else if (mode === 'opt' && options.length > 0) options[options.length - 1] += ' ' + line;
        else if (mode === 'exp') explanation += (explanation ? ' ' : '') + line;
      }
    }

    var qClean = qLines.join(' ').replace(/^(?:Q(?:uestion)?\s*\d*\s*[:.)-]|\d+\s*[.)-])\s*/i, '').trim();
    var cIdx = correctLetter ? (correctLetter.charCodeAt(0) - 65) : 0;
    if (cIdx < 0 || cIdx >= options.length) cIdx = 0;

    if (qClean && options.length >= 2) {
      mcqs.push({
        id: 'mcq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        type: 'mcq',
        question: qClean,
        options: options,
        correctIndex: cIdx,
        explanation: explanation
      });
    } else if (qClean && options.length === 0) {
      var rawBlankAns = '';
      for (var bj = 0; bj < lines.length; bj++) {
        var bAnsMatch = lines[bj].trim().match(/^(?:Ans(?:wer)?|Correct(?:\s*Answer)?)\s*[:.-]\s*(.*)$/i);
        if (bAnsMatch) {
          rawBlankAns = bAnsMatch[1].trim();
          break;
        }
      }
      var acceptedList = parseAcceptedAnswersList(rawBlankAns);
      if (acceptedList.length > 0) {
        mcqs.push({
          id: 'blank_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          type: 'blank',
          question: qClean,
          acceptedAnswers: acceptedList,
          explanation: explanation
        });
      }
    }
  }
  return mcqs;
}

function parseAcceptedAnswersList(rawAns) {
  var s = String(rawAns || '').trim();
  if (!s) return [];
  s = s.replace(/\((?:or|\/)\s*/gi, ', ').replace(/\)/g, '');
  var parts = s.split(/\s*(?:,|\/|\bor\b|\|)\s*/i);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i].trim();
    if (p && out.indexOf(p) === -1) out.push(p);
  }
  return out;
}

export {
  escapeHtml,
  formatInlineMarkdown,
  highlightCodeSyntax,
  stripLeadingIndentation,
  formatRichText,
  renderMermaidDiagrams,
  extractNeededFigures,
  parseQaBlocks,
  parseMcqBlocks,
  parseAcceptedAnswersList
};
