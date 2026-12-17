(function () {
      'use strict';

      /* ----------------------------------------------------------------------
         1. SANDBOX-SAFE STORAGE WRAPPER
         ---------------------------------------------------------------------- */
      var memoryStore = {};
      var safeStorage = {
        get: function (key) {
          try {
            return window.localStorage.getItem(key);
          } catch (e) {
            return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
          }
        },
        set: function (key, value) {
          memoryStore[key] = String(value);
          try {
            window.localStorage.setItem(key, String(value));
          } catch (e) {
            // Fallback already stored in memoryStore
          }
        },
        remove: function (key) {
          delete memoryStore[key];
          try {
            window.localStorage.removeItem(key);
          } catch (e) {
            // Ignore in sandboxed contexts
          }
        }
      };

      var STORAGE_KEYS = {
        THEME: 'assignment_hub_theme_v4',
        SCALE: 'assignment_hub_reader_scale_v4',
        CONTROLS_COLLAPSED: 'assignment_hub_controls_collapsed_v4',
        DENSITY: 'assignment_hub_reader_density_v4'
      };

      /* ----------------------------------------------------------------------
         2. ENVIRONMENT DETECTION (LOCAL CREATOR MODE VS. PUBLIC HOSTED MODE)
         ---------------------------------------------------------------------- */
      var isHostedPublic =
        (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1' &&
        window.location.hostname !== '' &&
        window.self === window.top;

      var state = {
        data: [],
        searchQuery: '',
        visitorPreview: false,
        readerScale: 1,
        readerDensity: 'normal',
        readerControlsCollapsed: true,
        activeAsgn: null,       // { subjectId, assignmentId }
        asgnMcqRevealAll: false,
        activeImpSubjectId: null,
        impChapterFilter: 'ALL',
        impSelfTest: false,
        impMcqRevealAll: false,
        impRevealed: {},
        activeMcqSubjectId: null,
        mcqSetFilter: 'ALL',
        mcqChapterFilter: 'ALL',
        mcqAnswerKeyMode: false,
        mcqSelections: {},      // { [mcqId]: selectedOptionIndex }
        activeFigureTarget: null, // { kind: 'qa'|'imp', subjectId, assignmentId, itemId }
        pendingConfirm: {},     // { [key]: timeoutId }
        toastTimer: null
      };

      /* ----------------------------------------------------------------------
         3. ENVIRONMENT MODE, THEME & READER SCALE CONTROLS
         ---------------------------------------------------------------------- */
      function isReadOnly() {
        return isHostedPublic || state.visitorPreview;
      }

      function applyEnvironmentClasses() {
        document.body.classList.toggle('hosted-env', isHostedPublic);
        document.body.classList.toggle('readonly-mode', isReadOnly());

        var modePill = document.getElementById('mode-pill');
        var modeHint = document.getElementById('mode-hint');
        var previewBtn = document.getElementById('btn-visitor-preview');

        if (modePill && modeHint && previewBtn) {
          if (state.visitorPreview) {
            modePill.className = 'mode-pill preview';
            modePill.textContent = 'Visitor Preview Mode (Read-Only)';
            modeHint.innerHTML = 'Viewing the exact read-only interface visitors see when hosted publicly.';
            previewBtn.textContent = 'Exit Visitor Preview';
          } else {
            modePill.className = 'mode-pill edit';
            modePill.textContent = 'Creator Edit Mode (Local)';
            modeHint.innerHTML = 'Edit freely here, then click <strong>Save data.json</strong> or <strong>Export .zip</strong> to publish.';
            previewBtn.textContent = 'Visitor Preview';
          }
        }
      }

      function updateThemeUI() {
        var current = document.documentElement.getAttribute('data-theme') || 'light';
        var slot = document.getElementById('theme-icon-slot');
        if (slot) {
          slot.innerHTML = current === 'dark'
            ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>'
            : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
        }
      }

      function toggleTheme() {
        var current = document.documentElement.getAttribute('data-theme') || 'light';
        var next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        safeStorage.set(STORAGE_KEYS.THEME, next);
        updateThemeUI();
      }

      function loadReaderScale() {
        var saved = safeStorage.get(STORAGE_KEYS.SCALE);
        setReaderScale(saved || 1, true);
      }

      function setReaderScale(scaleVal, skipSave) {
        var numeric = parseFloat(scaleVal);
        if (!numeric || numeric < 0.65 || numeric > 1.6) numeric = 1;
        state.readerScale = numeric;
        document.documentElement.style.setProperty('--reader-scale', String(numeric));

        var scaleBtns = document.querySelectorAll('.reader-scale-btn');
        for (var i = 0; i < scaleBtns.length; i++) {
          var btnScale = parseFloat(scaleBtns[i].getAttribute('data-scale'));
          scaleBtns[i].classList.toggle('active', Math.abs(btnScale - numeric) < 0.01);
        }

        if (!skipSave) {
          safeStorage.set(STORAGE_KEYS.SCALE, String(numeric));
        }
      }

      function applyReaderControlsCollapsed() {
        var boxes = document.querySelectorAll('.fullpage-box');
        for (var i = 0; i < boxes.length; i++) {
          boxes[i].classList.toggle('controls-collapsed', !!state.readerControlsCollapsed);
        }
        var toggleBtns = document.querySelectorAll('[data-toggle-reader-controls]');
        for (var j = 0; j < toggleBtns.length; j++) {
          toggleBtns[j].textContent = state.readerControlsCollapsed ? '⌄' : '^';
          toggleBtns[j].setAttribute('aria-expanded', state.readerControlsCollapsed ? 'false' : 'true');
          toggleBtns[j].title = state.readerControlsCollapsed
            ? 'Show reader controls (fonts, theme, MCQ mode)'
            : 'Hide reader controls';
        }
      }

      function loadReaderControlsCollapsed() {
        var saved = safeStorage.get(STORAGE_KEYS.CONTROLS_COLLAPSED);
        state.readerControlsCollapsed = saved === null ? true : saved === 'true';
        applyReaderControlsCollapsed();
      }

      function toggleReaderControlsCollapsed() {
        state.readerControlsCollapsed = !state.readerControlsCollapsed;
        safeStorage.set(STORAGE_KEYS.CONTROLS_COLLAPSED, String(state.readerControlsCollapsed));
        applyReaderControlsCollapsed();
      }

      function applyReaderDensity() {
        var d = state.readerDensity;
        var boxes = document.querySelectorAll('.fullpage-box');
        for (var i = 0; i < boxes.length; i++) {
          boxes[i].classList.remove('density-compact', 'density-mini');
          if (d === 'compact') boxes[i].classList.add('density-compact');
          else if (d === 'mini') boxes[i].classList.add('density-mini');
        }
        var label = d === 'mini' ? 'Cards: Mini' : (d === 'compact' ? 'Cards: Compact' : 'Cards: Normal');
        var btns = document.querySelectorAll('[data-cycle-density]');
        for (var j = 0; j < btns.length; j++) {
          btns[j].textContent = label;
          btns[j].className = d === 'normal' ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm';
        }
      }

      function loadReaderDensity() {
        var saved = safeStorage.get(STORAGE_KEYS.DENSITY);
        if (saved === 'normal' || saved === 'compact' || saved === 'mini') {
          state.readerDensity = saved;
        } else {
          state.readerDensity = 'normal';
        }
        applyReaderDensity();
      }

      function cycleReaderDensity() {
        if (state.readerDensity === 'normal') state.readerDensity = 'compact';
        else if (state.readerDensity === 'compact') state.readerDensity = 'mini';
        else state.readerDensity = 'normal';
        safeStorage.set(STORAGE_KEYS.DENSITY, state.readerDensity);
        applyReaderDensity();
      }

      /* ----------------------------------------------------------------------
         4. DATA NORMALIZATION & PERSISTENCE
         ---------------------------------------------------------------------- */
      function normalizeFigures(list) {
        if (!Array.isArray(list)) return [];
        return list.filter(function (f) {
          return f && typeof f.dataUrl === 'string' && (
            f.dataUrl.indexOf('data:image/') === 0 ||
            f.dataUrl.indexOf('images/') === 0 ||
            f.dataUrl.indexOf('./images/') === 0 ||
            f.dataUrl.indexOf('http://') === 0 ||
            f.dataUrl.indexOf('https://') === 0
          );
        }).map(function (f, idx) {
          return {
            id: f.id || ('fig_' + Date.now() + '_' + idx),
            dataUrl: f.dataUrl,
            caption: String(f.caption || '')
          };
        });
      }

      function normalizeDataset(rawList) {
        if (!Array.isArray(rawList)) return [];
        return rawList.map(function (subj, sIdx) {
          return {
            id: subj.id || ('subj_' + Date.now() + '_' + sIdx),
            name: String(subj.name || ('Subject ' + (sIdx + 1))),
            code: String(subj.code || ''),
            assignments: Array.isArray(subj.assignments) ? subj.assignments.map(function (asgn, aIdx) {
              return {
                id: asgn.id || ('asgn_' + Date.now() + '_' + sIdx + '_' + aIdx),
                title: String(asgn.title || ('Assignment ' + (aIdx + 1))),
                items: Array.isArray(asgn.items) ? asgn.items.map(function (qa, qIdx) {
                  var isMcq = qa.type === 'mcq' || (Array.isArray(qa.options) && qa.options.length >= 2);
                  if (isMcq) {
                    var opts = Array.isArray(qa.options) ? qa.options.map(String) : [];
                    var cIdx = typeof qa.correctIndex === 'number' ? qa.correctIndex : 0;
                    if (cIdx < 0 || cIdx >= opts.length) cIdx = 0;
                    return {
                      id: qa.id || ('qa_mcq_' + Date.now() + '_' + qIdx),
                      type: 'mcq',
                      question: String(qa.question || ''),
                      options: opts,
                      correctIndex: cIdx,
                      explanation: String(qa.explanation || ''),
                      figures: normalizeFigures(qa.figures),
                      neededFigures: Array.isArray(qa.neededFigures) ? qa.neededFigures.map(String) : []
                    };
                  }
                  return {
                    id: qa.id || ('qa_' + Date.now() + '_' + qIdx),
                    type: 'qa',
                    question: String(qa.question || ''),
                    answer: String(qa.answer || ''),
                    figures: normalizeFigures(qa.figures),
                    neededFigures: Array.isArray(qa.neededFigures) ? qa.neededFigures.map(String) : []
                  };
                }) : []
              };
            }) : [],
            imps: Array.isArray(subj.imps) ? subj.imps.map(function (imp, iIdx) {
              var isMcq = imp.type === 'mcq' || (Array.isArray(imp.options) && imp.options.length >= 2);
              if (isMcq) {
                var opts = Array.isArray(imp.options) ? imp.options.map(String) : [];
                var cIdx = typeof imp.correctIndex === 'number' ? imp.correctIndex : 0;
                if (cIdx < 0 || cIdx >= opts.length) cIdx = 0;
                return {
                  id: imp.id || ('imp_mcq_' + Date.now() + '_' + iIdx),
                  type: 'mcq',
                  chapter: String(imp.chapter || 'General'),
                  question: String(imp.question || ''),
                  options: opts,
                  correctIndex: cIdx,
                  explanation: String(imp.explanation || ''),
                  figures: normalizeFigures(imp.figures),
                  neededFigures: Array.isArray(imp.neededFigures) ? imp.neededFigures.map(String) : []
                };
              }
              return {
                id: imp.id || ('imp_' + Date.now() + '_' + iIdx),
                type: 'qa',
                chapter: String(imp.chapter || 'General'),
                question: String(imp.question || ''),
                answer: String(imp.answer || ''),
                figures: normalizeFigures(imp.figures),
                neededFigures: Array.isArray(imp.neededFigures) ? imp.neededFigures.map(String) : []
              };
            }) : [],
            mcqSets: (function () {
              function normMcq(mcq, mIdx) {
                if (mcq && mcq.type === 'blank') {
                  var acc = Array.isArray(mcq.acceptedAnswers)
                    ? mcq.acceptedAnswers.map(String).filter(Boolean)
                    : parseAcceptedAnswersList(mcq.answer || '');
                  return {
                    id: mcq.id || ('blank_' + Date.now() + '_' + mIdx),
                    type: 'blank',
                    chapter: String(mcq.chapter || 'General'),
                    question: String(mcq.question || ''),
                    acceptedAnswers: acc,
                    explanation: String(mcq.explanation || '')
                  };
                }
                var opts = Array.isArray(mcq.options) ? mcq.options.map(String) : [];
                var cIdx = typeof mcq.correctIndex === 'number' ? mcq.correctIndex : 0;
                if (cIdx < 0 || cIdx >= opts.length) cIdx = 0;
                return {
                  id: mcq.id || ('mcq_' + Date.now() + '_' + mIdx),
                  type: 'mcq',
                  chapter: String(mcq.chapter || 'General'),
                  question: String(mcq.question || ''),
                  options: opts,
                  correctIndex: cIdx,
                  explanation: String(mcq.explanation || '')
                };
              }
              if (Array.isArray(subj.mcqSets) && subj.mcqSets.length > 0) {
                return subj.mcqSets.map(function (setObj, setIdx) {
                  return {
                    id: setObj.id || ('mcqset_' + Date.now() + '_' + sIdx + '_' + setIdx),
                    name: String(setObj.name || ('Set ' + (setIdx + 1))),
                    note: String(setObj.note || ''),
                    mcqs: Array.isArray(setObj.mcqs) ? setObj.mcqs.map(normMcq) : []
                  };
                });
              }
              var legacyMcqs = Array.isArray(subj.mcqs) ? subj.mcqs.map(normMcq) : [];
              if (legacyMcqs.length > 0) {
                return [{
                  id: 'mcqset_' + (subj.id || ('s' + sIdx)) + '_default',
                  name: 'Question Bank',
                  note: '',
                  mcqs: legacyMcqs
                }];
              }
              return [];
            })()
          };
        });
      }

      var IDB_NAME = 'assignment_hub_db_v4';
      var IDB_STORE = 'drafts';
      var IDB_KEY = 'current_dataset';

      function openDraftDb(cb) {
        if (!window.indexedDB) {
          cb(null);
          return;
        }
        try {
          var req = window.indexedDB.open(IDB_NAME, 1);
          req.onupgradeneeded = function (e) {
            var db = e.target.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
              db.createObjectStore(IDB_STORE);
            }
          };
          req.onsuccess = function (e) { cb(e.target.result); };
          req.onerror = function () { cb(null); };
        } catch (e) {
          cb(null);
        }
      }

      function idbGetDraft(cb) {
        openDraftDb(function (db) {
          if (!db) { cb(null); return; }
          try {
            var tx = db.transaction(IDB_STORE, 'readonly');
            var req = tx.objectStore(IDB_STORE).get(IDB_KEY);
            req.onsuccess = function () { cb(req.result || null); };
            req.onerror = function () { cb(null); };
          } catch (e) { cb(null); }
        });
      }

      function idbSetDraft(payload) {
        openDraftDb(function (db) {
          if (!db) return;
          try {
            var tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(payload, IDB_KEY);
          } catch (e) { /* ignore */ }
        });
      }

      function idbClearDraft(cb) {
        openDraftDb(function (db) {
          if (!db) { if (cb) cb(); return; }
          try {
            var tx = db.transaction(IDB_STORE, 'readwrite');
            var req = tx.objectStore(IDB_STORE).delete(IDB_KEY);
            req.onsuccess = function () { if (cb) cb(); };
            req.onerror = function () { if (cb) cb(); };
          } catch (e) { if (cb) cb(); }
        });
      }

      function fetchJsonData(url) {
        if (typeof window.fetch !== 'function' || window.location.protocol === 'file:') {
          return Promise.resolve(null);
        }
        return window.fetch(url, { cache: 'no-cache' })
          .then(function (res) {
            if (!res.ok) return null;
            return res.json();
          })
          .then(function (data) {
            return Array.isArray(data) ? normalizeDataset(data) : null;
          })
          .catch(function () { return null; });
      }

      function refreshAllViews() {
        renderDashboard();
        if (state.activeAsgn) renderAssignmentModal();
        if (state.activeImpSubjectId) renderImpModal();
        if (state.activeMcqSubjectId) renderMcqModal();
        handleInitialUrlRoute();
      }

      function loadInitialData() {
        if (isHostedPublic) {
          fetchJsonData('./data.json').then(function (remoteData) {
            state.data = remoteData || [];
            refreshAllViews();
          });
          return;
        }
        // Local creator mode: prefer IndexedDB draft (handles large images cleanly), else load data.json
        idbGetDraft(function (draft) {
          if (draft && Array.isArray(draft.data)) {
            state.data = normalizeDataset(draft.data);
            refreshAllViews();
            return;
          }
          fetchJsonData('./data.json').then(function (localData) {
            if (localData && localData.length > 0) {
              state.data = localData;
              refreshAllViews();
            }
          });
        });
      }

      function loadSampleDemo() {
        fetchJsonData('./sample-data.json').then(function (demo) {
          if (demo && demo.length > 0) {
            state.data = demo;
            refreshAllViews();
            showToast('Loaded sample demo dataset (in memory — reload or Reset to clear).', 4000);
          } else {
            showToast('Could not load sample-data.json (run a local server or restore sample-data.json manually).', 4500);
          }
        });
      }

      function persistData() {
        if (isHostedPublic) return;
        idbSetDraft({ savedAt: Date.now(), data: state.data });
      }

      /* ----------------------------------------------------------------------
         5. TWO-STEP INLINE CONFIRMATION HELPER (ZERO window.confirm / alert)
         ---------------------------------------------------------------------- */
      function showToast(msg, durationMs) {
        var el = document.getElementById('toast-banner');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        if (state.toastTimer) clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(function () {
          el.classList.remove('show');
        }, durationMs || 3200);
      }

      function createTwoStepDeleteControl(options) {
        var wrap = document.createElement('span');
        wrap.className = 'two-step-wrap';
        wrap.setAttribute('data-two-step', options.key);

        var idleBtn = document.createElement('button');
        idleBtn.type = 'button';
        idleBtn.className = options.idleClass || 'btn-del-idle';
        idleBtn.textContent = options.idleLabel || 'Delete';
        idleBtn.title = options.title || 'Click to verify action';

        idleBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          renderConfirmState();
        });

        function renderIdleState() {
          if (state.pendingConfirm[options.key]) {
            clearTimeout(state.pendingConfirm[options.key]);
            delete state.pendingConfirm[options.key];
          }
          wrap.innerHTML = '';
          wrap.appendChild(idleBtn);
        }

        function renderConfirmState() {
          wrap.innerHTML = '';
          var confirmBtn = document.createElement('button');
          confirmBtn.type = 'button';
          confirmBtn.className = 'btn-del-confirm';
          confirmBtn.textContent = options.confirmLabel || 'Confirm';

          var cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'btn-del-cancel';
          cancelBtn.textContent = 'Cancel';

          confirmBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            if (state.pendingConfirm[options.key]) {
              clearTimeout(state.pendingConfirm[options.key]);
              delete state.pendingConfirm[options.key];
            }
            options.onConfirm();
          });

          cancelBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            renderIdleState();
          });

          wrap.appendChild(confirmBtn);
          wrap.appendChild(cancelBtn);

          if (state.pendingConfirm[options.key]) {
            clearTimeout(state.pendingConfirm[options.key]);
          }
          state.pendingConfirm[options.key] = setTimeout(renderIdleState, 4000);
        }

        wrap.appendChild(idleBtn);
        return wrap;
      }

      /* ----------------------------------------------------------------------
         6. RICH CONTENT FORMATTER & AI TEXT PARSER
         ---------------------------------------------------------------------- */
      function escapeHtml(str) {
        return String(str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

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

      function formatInlineMarkdown(rawText) {
        var escaped = escapeHtml(rawText);
        var tokens = [];
        // Protect inline code first
        escaped = escaped.replace(/`([^`]+)`/g, function (_, code) {
          var idx = tokens.length;
          tokens.push('<code class="inline-code">' + code + '</code>');
          return '@@TOK' + idx + '@@';
        });
        // Protect and render LaTeX math ($...$ or $$...$$)
        escaped = escaped.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, function (_, blockMath, inlineMath) {
          var idx = tokens.length;
          tokens.push(formatMathTokens(blockMath !== undefined ? blockMath : inlineMath));
          return '@@TOK' + idx + '@@';
        });
        // Bold formatting (**text**)
        escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        // Auto-bold lead-in terms before colons (e.g., "Step 1 (Name): explanation")
        if (!/^<strong>/.test(escaped)) {
          escaped = escaped.replace(/^([A-Za-z0-9][A-Za-z0-9\s/()&+'.,-]{1,60}:)(?=\s|$)/, '<strong>$1</strong>');
        }
        escaped = escaped.replace(/@@TOK(\d+)@@/g, function (_, i) {
          return tokens[Number(i)];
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
        out = out.replace(/(&quot;(?:\\.|[^&])*?&quot;|&#39;(?:\\.|[^&])*?&#39;)/g, function (m) {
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

      /* ----------------------------------------------------------------------
         7. LOOKUP HELPERS & RENDERING: DASHBOARD
         ---------------------------------------------------------------------- */
      function findSubject(subjectId) {
        for (var i = 0; i < state.data.length; i++) {
          if (state.data[i].id === subjectId) return state.data[i];
        }
        return null;
      }

      function findAssignment(subject, assignmentId) {
        if (!subject) return null;
        for (var i = 0; i < subject.assignments.length; i++) {
          if (subject.assignments[i].id === assignmentId) return subject.assignments[i];
        }
        return null;
      }

      function matchesQuery(text, query) {
        if (!query) return true;
        return String(text || '').toLowerCase().indexOf(query) !== -1;
      }

      function getFilteredSubjects() {
        var q = state.searchQuery.trim().toLowerCase();
        if (!q) return state.data;

        var results = [];
        for (var i = 0; i < state.data.length; i++) {
          var subj = state.data[i];
          var subjDirectMatch = matchesQuery(subj.name, q) || matchesQuery(subj.code, q);

          var matchedAssignments = subj.assignments.filter(function (asgn) {
            if (subjDirectMatch || matchesQuery(asgn.title, q)) return true;
            return asgn.items.some(function (qa) {
              return matchesQuery(qa.question, q) || matchesQuery(qa.answer, q);
            });
          });

          var matchedImps = subj.imps.filter(function (imp) {
            return subjDirectMatch ||
              matchesQuery(imp.chapter, q) ||
              matchesQuery(imp.question, q) ||
              matchesQuery(imp.answer, q);
          });

          var matchedMcqSets = [];
          var subjSets = Array.isArray(subj.mcqSets) ? subj.mcqSets : [];
          for (var ms = 0; ms < subjSets.length; ms++) {
            var setItem = subjSets[ms];
            var setDirectMatch = subjDirectMatch || matchesQuery(setItem.name, q) || matchesQuery(setItem.note, q);
            var matchedInSet = (setItem.mcqs || []).filter(function (mcq) {
              return setDirectMatch ||
                matchesQuery(mcq.chapter, q) ||
                matchesQuery(mcq.question, q) ||
                (Array.isArray(mcq.options) && mcq.options.some(function (opt) { return matchesQuery(opt, q); })) ||
                (Array.isArray(mcq.acceptedAnswers) && mcq.acceptedAnswers.some(function (ans) { return matchesQuery(ans, q); }));
            });
            if (setDirectMatch || matchedInSet.length > 0) {
              matchedMcqSets.push({
                id: setItem.id,
                name: setItem.name,
                note: setItem.note,
                mcqs: setDirectMatch ? setItem.mcqs : matchedInSet
              });
            }
          }

          if (subjDirectMatch || matchedAssignments.length > 0 || matchedImps.length > 0 || matchedMcqSets.length > 0) {
            results.push({
              id: subj.id,
              name: subj.name,
              code: subj.code,
              assignments: subjDirectMatch ? subj.assignments : matchedAssignments,
              imps: subjDirectMatch ? subj.imps : matchedImps,
              mcqSets: subjDirectMatch ? subjSets : matchedMcqSets
            });
          }
        }
        return results;
      }

      function renderDashboard() {
        var statsEl = document.getElementById('workspace-stats');
        var jumpNavEl = document.getElementById('quick-jump-nav');
        var listEl = document.getElementById('subjects-container');

        var totalAsgns = 0;
        var totalImps = 0;
        var totalMcqs = 0;
        for (var i = 0; i < state.data.length; i++) {
          totalAsgns += state.data[i].assignments.length;
          totalImps += state.data[i].imps.length;
          totalMcqs += getSubjectMcqCount(state.data[i]);
        }

        statsEl.innerHTML =
          '<span><strong>' + state.data.length + '</strong> Subjects</span>' +
          '<span>•</span>' +
          '<span><strong>' + totalAsgns + '</strong> Assignments</span>' +
          '<span>•</span>' +
          '<span><strong>' + totalImps + '</strong> IMPs</span>' +
          '<span>•</span>' +
          '<span><strong>' + totalMcqs + '</strong> 1 Mark</span>';

        var visibleSubjects = getFilteredSubjects();

        jumpNavEl.innerHTML = '';
        for (var j = 0; j < visibleSubjects.length; j++) {
          var s = visibleSubjects[j];
          var pill = document.createElement('a');
          pill.className = 'jump-pill';
          pill.href = '#subject-' + s.id;
          pill.innerHTML =
            '<span>' + escapeHtml(s.name) + '</span>' +
            '<span class="jump-pill-badge">' + s.assignments.length + '</span>';
          jumpNavEl.appendChild(pill);
        }

        listEl.innerHTML = '';

        if (visibleSubjects.length === 0) {
          var empty = document.createElement('div');
          empty.className = 'empty-box';
          empty.innerHTML = state.searchQuery
            ? '<h4>No matching study material found</h4><p>No subjects, assignments, Q&amp;As, IMPs, or MCQs matched "' + escapeHtml(state.searchQuery) + '".</p>'
            : '<h4>No subjects added yet</h4><p>Add your own study material with <strong>+ Upload Content</strong> (local mode), or preview the layout with the sample dataset.</p>';
          if (!state.searchQuery) {
            var demoBtn = document.createElement('button');
            demoBtn.type = 'button';
            demoBtn.className = 'btn btn-secondary btn-sm';
            demoBtn.style.marginTop = '1rem';
            demoBtn.textContent = 'Load Sample Data';
            demoBtn.addEventListener('click', loadSampleDemo);
            empty.appendChild(demoBtn);
          }
          listEl.appendChild(empty);
          return;
        }

        for (var k = 0; k < visibleSubjects.length; k++) {
          listEl.appendChild(buildSubjectCard(visibleSubjects[k]));
        }
      }

      function buildSubjectCard(subj) {
        var card = document.createElement('article');
        card.className = 'subject-card';
        card.id = 'subject-' + subj.id;

        var totalQaCount = 0;
        for (var i = 0; i < subj.assignments.length; i++) {
          totalQaCount += subj.assignments[i].items.length;
        }

        var topRow = document.createElement('div');
        topRow.className = 'subject-card-top';

        var titleGroup = document.createElement('div');
        titleGroup.className = 'subject-title-group';
        titleGroup.innerHTML =
          '<h3>' + escapeHtml(subj.name) + '</h3>' +
          (subj.code ? '<span class="subject-code-tag">' + escapeHtml(subj.code) + '</span>' : '');

        var topActions = document.createElement('div');
        topActions.className = 'subject-top-actions';

        var summarySpan = document.createElement('span');
        summarySpan.className = 'subject-qa-summary';
        summarySpan.textContent = subj.assignments.length + ' Assignments • ' + totalQaCount + ' Q&As';
        topActions.appendChild(summarySpan);

        if (!isReadOnly()) {
          var quickUploadBtn = document.createElement('button');
          quickUploadBtn.type = 'button';
          quickUploadBtn.className = 'btn btn-secondary btn-sm admin-only';
          quickUploadBtn.textContent = '+ Add to ' + subj.name;
          quickUploadBtn.addEventListener('click', function () {
            openUploadModal(subj.id, 'assignment');
          });
          topActions.appendChild(quickUploadBtn);

          var delSubjCtrl = createTwoStepDeleteControl({
            key: 'del_subj_' + subj.id,
            idleLabel: 'Delete Subject',
            confirmLabel: 'Confirm Delete',
            title: 'Delete entire subject',
            onConfirm: function () {
              deleteSubject(subj.id);
            }
          });
          delSubjCtrl.classList.add('admin-only');
          topActions.appendChild(delSubjCtrl);
        }

        topRow.appendChild(titleGroup);
        topRow.appendChild(topActions);
        card.appendChild(topRow);

        if (subj.assignments.length > 0) {
          var grid = document.createElement('div');
          grid.className = 'assignments-grid';
          for (var a = 0; a < subj.assignments.length; a++) {
            grid.appendChild(buildAssignmentCard(subj, subj.assignments[a]));
          }
          card.appendChild(grid);
        }

        var impBar = document.createElement('div');
        impBar.className = 'exam-prep-bar';

        var impTag = document.createElement('span');
        impTag.className = 'exam-prep-tag';
        impTag.textContent = 'Exam Focus';

        var impBtns = document.createElement('div');
        impBtns.className = 'exam-prep-buttons';

        var impBtn = document.createElement('button');
        impBtn.type = 'button';
        impBtn.className = 'btn-imp-launch';
        impBtn.innerHTML =
          '<span>IMP Questions</span>' +
          '<span class="count-pill pill-imp">' + subj.imps.length + '</span>';
        impBtn.addEventListener('click', function () {
          openImpReader(subj.id);
        });

        impBtns.appendChild(impBtn);
        impBar.appendChild(impTag);
        impBar.appendChild(impBtns);
        card.appendChild(impBar);

        var mcqBar = document.createElement('div');
        mcqBar.className = 'exam-prep-bar';
        mcqBar.style.marginTop = '0.65rem';

        var mcqTag = document.createElement('span');
        mcqTag.className = 'exam-prep-tag';
        mcqTag.textContent = '1 Mark Section';

        var mcqBtns = document.createElement('div');
        mcqBtns.className = 'exam-prep-buttons';
        mcqBtns.style.flexWrap = 'wrap';

        var mcqSets = getSubjectMcqSets(subj);
        var totalMcqCount = getSubjectMcqCount(subj);

        if (mcqSets.length > 0) {
          for (var ms = 0; ms < mcqSets.length; ms++) {
            (function (setObj) {
              var setBtn = document.createElement('button');
              setBtn.type = 'button';
              setBtn.className = 'btn-mcq-launch';
              if (setObj.note) setBtn.title = setObj.note;
              setBtn.innerHTML =
                '<span>' + escapeHtml(setObj.name) + '</span>' +
                '<span class="count-pill pill-mcq">' + (setObj.mcqs ? setObj.mcqs.length : 0) + '</span>';
              setBtn.addEventListener('click', function () {
                openMcqReader(subj.id, setObj.id);
              });
              mcqBtns.appendChild(setBtn);
            })(mcqSets[ms]);
          }

          var allMcqBtn = document.createElement('button');
          allMcqBtn.type = 'button';
          allMcqBtn.className = 'btn-mcq-launch';
          allMcqBtn.innerHTML =
            '<span>All 1 Mark</span>' +
            '<span class="count-pill pill-mcq">' + totalMcqCount + '</span>';
          allMcqBtn.addEventListener('click', function () {
            openMcqReader(subj.id, 'ALL');
          });
          mcqBtns.appendChild(allMcqBtn);
        } else {
          var emptyMcqBtn = document.createElement('button');
          emptyMcqBtn.type = 'button';
          emptyMcqBtn.className = 'btn-mcq-launch';
          emptyMcqBtn.innerHTML =
            '<span>1 Mark Practice</span>' +
            '<span class="count-pill pill-mcq">0</span>';
          emptyMcqBtn.addEventListener('click', function () {
            openMcqReader(subj.id, 'ALL');
          });
          mcqBtns.appendChild(emptyMcqBtn);
        }

        mcqBar.appendChild(mcqTag);
        mcqBar.appendChild(mcqBtns);
        card.appendChild(mcqBar);

        return card;
      }

      function buildAssignmentCard(subj, asgn) {
        var el = document.createElement('div');
        el.className = 'assignment-card' + (asgn.items.length === 0 ? ' is-empty' : '');
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');

        var top = document.createElement('div');
        top.className = 'assignment-card-top';

        var title = document.createElement('span');
        title.className = 'assignment-card-title';
        title.textContent = asgn.title;

        var rightGroup = document.createElement('div');
        rightGroup.className = 'assignment-card-right';

        var badge = document.createElement('span');
        badge.className = 'count-pill ' + (asgn.items.length > 0 ? 'pill-primary' : 'pill-muted');
        badge.textContent = asgn.items.length + (asgn.items.length === 1 ? ' Q&A' : ' Q&As');
        rightGroup.appendChild(badge);

        if (!isReadOnly()) {
          var delAsgnCtrl = createTwoStepDeleteControl({
            key: 'del_asgn_' + asgn.id,
            idleClass: 'btn-del-idle assign-x',
            idleLabel: '×',
            confirmLabel: 'Delete',
            title: 'Delete assignment',
            onConfirm: function () {
              deleteAssignment(subj.id, asgn.id);
            }
          });
          delAsgnCtrl.classList.add('admin-only');
          rightGroup.appendChild(delAsgnCtrl);
        }

        top.appendChild(title);
        top.appendChild(rightGroup);

        var bottom = document.createElement('div');
        bottom.className = 'assignment-card-bottom';

        var hint = document.createElement('span');
        hint.className = 'assignment-card-chapter';
        hint.textContent = asgn.items.length > 0
          ? 'Open full-page Q&A reader →'
          : (isReadOnly() ? 'No questions uploaded yet' : 'Empty — click to upload Q&As →');

        bottom.appendChild(hint);

        el.appendChild(top);
        el.appendChild(bottom);

        el.addEventListener('click', function () {
          if (asgn.items.length === 0 && !isReadOnly()) {
            openUploadModal(subj.id, 'assignment', asgn.id);
          } else {
            openAssignmentReader(subj.id, asgn.id);
          }
        });

        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            el.click();
          }
        });

        return el;
      }

      /* ----------------------------------------------------------------------
         8. FULL-PAGE READER 1: ASSIGNMENT Q&A VIEWER
         ---------------------------------------------------------------------- */
      function openAssignmentReader(subjectId, assignmentId) {
        state.activeAsgn = { subjectId: subjectId, assignmentId: assignmentId };
        state.asgnMcqRevealAll = false;
        syncUrlParams({ asgn: assignmentId });
        renderAssignmentModal();
        openModal('assignment-modal');
        var bodyEl = document.getElementById('asgn-modal-body');
        if (bodyEl) bodyEl.scrollTop = 0;
      }

      function renderAssignmentModal() {
        if (!state.activeAsgn) return;
        var subj = findSubject(state.activeAsgn.subjectId);
        var asgn = findAssignment(subj, state.activeAsgn.assignmentId);
        if (!subj || !asgn) {
          closeModal('assignment-modal');
          return;
        }

        document.getElementById('asgn-modal-title').textContent = asgn.title;
        var asgnMcqCount = asgn.items.filter(function (it) { return it.type === 'mcq'; }).length;
        var asgnQaCount = asgn.items.length - asgnMcqCount;
        var countLabel = asgnMcqCount > 0 && asgnQaCount > 0
          ? (asgn.items.length + ' Questions (' + asgnQaCount + ' Q&A, ' + asgnMcqCount + ' MCQ)')
          : (asgnMcqCount > 0
              ? (asgnMcqCount + (asgnMcqCount === 1 ? ' MCQ' : ' MCQs'))
              : (asgn.items.length + (asgn.items.length === 1 ? ' Question' : ' Questions')));
        document.getElementById('asgn-modal-subtitle').textContent = subj.name + ' • ' + countLabel;

        var toggleAsgnMcqBtn = document.getElementById('btn-toggle-asgn-mcq-key');
        if (toggleAsgnMcqBtn) {
          if (asgnMcqCount > 0) {
            toggleAsgnMcqBtn.classList.remove('hidden');
            toggleAsgnMcqBtn.textContent = state.asgnMcqRevealAll
              ? 'MCQ Answers: Shown'
              : 'MCQ Answers: Interactive';
          } else {
            toggleAsgnMcqBtn.classList.add('hidden');
          }
        }

        var idx = -1;
        for (var i = 0; i < subj.assignments.length; i++) {
          if (subj.assignments[i].id === asgn.id) {
            idx = i;
            break;
          }
        }
        var prevBtn = document.getElementById('btn-prev-asgn');
        var nextBtn = document.getElementById('btn-next-asgn');
        prevBtn.disabled = idx <= 0;
        nextBtn.disabled = idx === -1 || idx >= subj.assignments.length - 1;

        var delSlot = document.getElementById('asgn-delete-whole-slot');
        delSlot.innerHTML = '';
        if (!isReadOnly()) {
          delSlot.appendChild(createTwoStepDeleteControl({
            key: 'modal_del_asgn_' + asgn.id,
            idleLabel: 'Delete Assignment',
            confirmLabel: 'Confirm Delete',
            onConfirm: function () {
              deleteAssignment(subj.id, asgn.id);
              closeModal('assignment-modal');
            }
          }));
        }

        var jumpBar = document.getElementById('asgn-jump-bar');
        jumpBar.innerHTML = '';
        if (asgn.items.length > 0) {
          var jumpRow = document.createElement('div');
          jumpRow.className = 'filter-pills-row';
          for (var q = 0; q < asgn.items.length; q++) {
            (function (qIndex, qItem) {
              var jBtn = document.createElement('button');
              jBtn.type = 'button';
              jBtn.className = 'jump-pill';
              jBtn.textContent = (qItem.type === 'mcq' ? 'MCQ ' : 'Q') + (qIndex + 1);
              jBtn.addEventListener('click', function () {
                var targetEl = document.getElementById('asgn-item-' + qItem.id);
                if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
              });
              jumpRow.appendChild(jBtn);
            })(q, asgn.items[q]);
          }
          jumpBar.appendChild(jumpRow);
        }

        var bodyEl = document.getElementById('asgn-modal-body');
        bodyEl.innerHTML = '';

        if (asgn.items.length === 0) {
          var empty = document.createElement('div');
          empty.className = 'empty-box';
          empty.innerHTML = '<h4>This assignment has no Q&amp;As yet</h4><p>Add Q&amp;A blocks using the uploader to start studying.</p>';
          bodyEl.appendChild(empty);
          return;
        }

        for (var j = 0; j < asgn.items.length; j++) {
          var item = asgn.items[j];
          var qCard = document.createElement('div');
          qCard.className = 'qa-item-card';
          qCard.id = 'asgn-item-' + item.id;

          var qHead = document.createElement('div');
          qHead.className = 'qa-item-head';

          var qWrap = document.createElement('div');
          qWrap.className = 'qa-question-wrap';
          qWrap.innerHTML =
            '<span class="q-number-badge' + (item.type === 'mcq' ? ' mcq' : '') + '">' + (item.type === 'mcq' ? 'MCQ ' : 'Q') + (j + 1) + '</span>' +
            '<div class="qa-question-text">' + formatInlineMarkdown(item.question) + '</div>';

          qHead.appendChild(qWrap);

          if (!isReadOnly()) {
            var actWrap = document.createElement('div');
            actWrap.className = 'qa-item-actions admin-only';
            (function (itemObj) {
              var figBtn = document.createElement('button');
              figBtn.type = 'button';
              figBtn.className = 'btn btn-secondary btn-sm';
              figBtn.textContent = '+ Figure';
              figBtn.title = 'Attach or paste diagram/image to this question';
              figBtn.addEventListener('click', function () {
                toggleInlineFigureUploader('qa', subj.id, asgn.id, itemObj.id);
              });
              actWrap.appendChild(figBtn);
            })(item);
            actWrap.appendChild(createTwoStepDeleteControl({
              key: 'del_qa_' + item.id,
              idleLabel: 'Delete',
              confirmLabel: 'Confirm',
              onConfirm: function () {
                deleteQaItem(subj.id, asgn.id, item.id);
              }
            }));
            qHead.appendChild(actWrap);
          }

          qCard.appendChild(qHead);

          if (item.type === 'mcq') {
            qCard.appendChild(buildInlineMcqBody(item, state.asgnMcqRevealAll, function () {
              renderAssignmentModal();
            }));
          } else {
            var ansDiv = document.createElement('div');
            ansDiv.className = 'rich-content';
            ansDiv.innerHTML = formatRichText(item.answer);
            qCard.appendChild(ansDiv);
          }

          appendFiguresAndAlerts(qCard, item, 'qa', subj.id, asgn.id);
          bodyEl.appendChild(qCard);
        }
        renderMermaidDiagrams(bodyEl);
      }

      /* ----------------------------------------------------------------------
         9. FULL-PAGE READER 2: IMP QUESTIONS (EXAM FOCUS) VIEWER
         ---------------------------------------------------------------------- */
      function openImpReader(subjectId) {
        state.activeImpSubjectId = subjectId;
        state.impChapterFilter = 'ALL';
        state.impSelfTest = false;
        state.impMcqRevealAll = false;
        state.impRevealed = {};
        var subj = findSubject(subjectId);
        syncUrlParams({ imp: subj ? subj.name.toLowerCase() : subjectId });
        renderImpModal();
        openModal('imp-modal');
        var bodyEl = document.getElementById('imp-modal-body');
        if (bodyEl) bodyEl.scrollTop = 0;
      }

      function renderImpModal() {
        var subj = findSubject(state.activeImpSubjectId);
        if (!subj) {
          closeModal('imp-modal');
          return;
        }

        document.getElementById('imp-modal-title').textContent = subj.name + ' — IMP Questions';
        document.getElementById('imp-modal-subtitle').textContent =
          'High-Yield Exam Revision • ' + subj.imps.length + (subj.imps.length === 1 ? ' Question' : ' Questions');

        var selfTestBtn = document.getElementById('btn-toggle-selftest');
        selfTestBtn.textContent = state.impSelfTest ? 'Self-Test Mode: ON' : 'Self-Test Mode: OFF';
        selfTestBtn.className = state.impSelfTest ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';

        var impMcqCount = subj.imps.filter(function (it) { return it.type === 'mcq'; }).length;
        var toggleImpMcqBtn = document.getElementById('btn-toggle-imp-mcq-key');
        if (toggleImpMcqBtn) {
          if (impMcqCount > 0) {
            toggleImpMcqBtn.classList.remove('hidden');
            toggleImpMcqBtn.textContent = state.impMcqRevealAll
              ? 'MCQ Answers: Shown'
              : 'MCQ Answers: Interactive';
          } else {
            toggleImpMcqBtn.classList.add('hidden');
          }
        }

        var filterBar = document.getElementById('imp-filter-bar');
        filterBar.innerHTML = '';

        var chapters = ['ALL'];
        for (var i = 0; i < subj.imps.length; i++) {
          var ch = subj.imps[i].chapter || 'General';
          if (chapters.indexOf(ch) === -1) chapters.push(ch);
        }

        var pillsRow = document.createElement('div');
        pillsRow.className = 'filter-pills-row';
        for (var c = 0; c < chapters.length; c++) {
          (function (chName) {
            var pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'filter-pill' + (state.impChapterFilter === chName ? ' active' : '');
            pill.textContent = chName === 'ALL' ? 'All Chapters (' + subj.imps.length + ')' : chName;
            pill.addEventListener('click', function () {
              state.impChapterFilter = chName;
              renderImpModal();
            });
            pillsRow.appendChild(pill);
          })(chapters[c]);
        }
        filterBar.appendChild(pillsRow);

        var bodyEl = document.getElementById('imp-modal-body');
        bodyEl.innerHTML = '';

        var filteredImps = subj.imps.filter(function (imp) {
          return state.impChapterFilter === 'ALL' || (imp.chapter || 'General') === state.impChapterFilter;
        });

        if (filteredImps.length === 0) {
          var empty = document.createElement('div');
          empty.className = 'empty-box';
          empty.innerHTML = '<h4>No IMP questions available</h4><p>Upload high-yield exam questions for ' + escapeHtml(subj.name) + ' to revise here.</p>';
          bodyEl.appendChild(empty);
          return;
        }

        for (var j = 0; j < filteredImps.length; j++) {
          var imp = filteredImps[j];
          var card = document.createElement('div');
          card.className = 'qa-item-card';

          var head = document.createElement('div');
          head.className = 'qa-item-head';

          var qWrap = document.createElement('div');
          qWrap.className = 'qa-question-wrap';
          qWrap.innerHTML =
            '<span class="q-number-badge imp">IMP ' + (j + 1) + '</span>' +
            '<div class="qa-question-text">' + formatInlineMarkdown(imp.question) + '</div>';

          var rightMeta = document.createElement('div');
          rightMeta.className = 'qa-item-actions';

          var chTag = document.createElement('span');
          chTag.className = 'count-pill pill-imp';
          chTag.textContent = imp.chapter || 'General';
          rightMeta.appendChild(chTag);

          if (!isReadOnly()) {
            (function (impObj) {
              var figBtn = document.createElement('button');
              figBtn.type = 'button';
              figBtn.className = 'btn btn-secondary btn-sm admin-only';
              figBtn.textContent = '+ Figure';
              figBtn.title = 'Attach or paste diagram/image to this question';
              figBtn.addEventListener('click', function () {
                toggleInlineFigureUploader('imp', subj.id, null, impObj.id);
              });
              rightMeta.appendChild(figBtn);
            })(imp);

            var delCtrl = createTwoStepDeleteControl({
              key: 'del_imp_' + imp.id,
              idleLabel: 'Delete',
              confirmLabel: 'Confirm',
              onConfirm: function () {
                deleteImpItem(subj.id, imp.id);
              }
            });
            delCtrl.classList.add('admin-only');
            rightMeta.appendChild(delCtrl);
          }

          head.appendChild(qWrap);
          head.appendChild(rightMeta);
          card.appendChild(head);

          var isRevealed = !state.impSelfTest || Boolean(state.impRevealed[imp.id]);
          if (isRevealed) {
            if (imp.type === 'mcq') {
              card.appendChild(buildInlineMcqBody(imp, state.impMcqRevealAll, function () {
                renderImpModal();
              }));
            } else {
              var ansDiv = document.createElement('div');
              ansDiv.className = 'rich-content';
              ansDiv.innerHTML = formatRichText(imp.answer);
              card.appendChild(ansDiv);
            }
            appendFiguresAndAlerts(card, imp, 'imp', subj.id, null);
          } else {
            (function (impId) {
              var mask = document.createElement('div');
              mask.className = 'selftest-mask';
              mask.innerHTML = '<span>Answer hidden in Self-Test Mode. Recall the key points first.</span>';
              var revBtn = document.createElement('button');
              revBtn.type = 'button';
              revBtn.className = 'btn btn-primary btn-sm';
              revBtn.textContent = 'Reveal Answer';
              revBtn.addEventListener('click', function () {
                state.impRevealed[impId] = true;
                renderImpModal();
              });
              mask.appendChild(revBtn);
              card.appendChild(mask);
            })(imp.id);
          }

          bodyEl.appendChild(card);
        }
        renderMermaidDiagrams(bodyEl);
      }

      /* ----------------------------------------------------------------------
         10. FULL-PAGE READER 3: MCQ PRACTICE & ANSWER KEY VIEWER
         ---------------------------------------------------------------------- */
      function isPriorityExamChapter(chapterName) {
        var c = String(chapterName || '').trim().toLowerCase();
        return /\b(priority|high-yield|imp)\b/.test(c);
      }

      function getSubjectMcqSets(subj) {
        return (subj && Array.isArray(subj.mcqSets)) ? subj.mcqSets : [];
      }

      function findMcqSet(subj, setId) {
        var sets = getSubjectMcqSets(subj);
        for (var i = 0; i < sets.length; i++) {
          if (sets[i].id === setId) return sets[i];
        }
        return null;
      }

      function getSubjectMcqCount(subj) {
        var sets = getSubjectMcqSets(subj);
        var count = 0;
        for (var i = 0; i < sets.length; i++) {
          count += (sets[i].mcqs ? sets[i].mcqs.length : 0);
        }
        return count;
      }

      function getSortedMcqList(mcqArray) {
        return Array.isArray(mcqArray) ? mcqArray.slice() : [];
      }

      function openMcqReader(subjectId, preselectSetId) {
        state.activeMcqSubjectId = subjectId;
        state.mcqSetFilter = preselectSetId || 'ALL';
        state.mcqChapterFilter = 'ALL';
        state.mcqAnswerKeyMode = false;
        var subj = findSubject(subjectId);
        syncUrlParams({ mcq: subj ? subj.name.toLowerCase() : subjectId });
        renderMcqModal();
        openModal('mcq-modal');
        var bodyEl = document.getElementById('mcq-modal-body');
        if (bodyEl) bodyEl.scrollTop = 0;
      }

      function renderMcqModal() {
        var subj = findSubject(state.activeMcqSubjectId);
        if (!subj) {
          closeModal('mcq-modal');
          return;
        }

        var sets = getSubjectMcqSets(subj);
        var activeSet = state.mcqSetFilter === 'ALL' ? null : findMcqSet(subj, state.mcqSetFilter);
        if (state.mcqSetFilter !== 'ALL' && !activeSet) {
          state.mcqSetFilter = 'ALL';
        }

        var allMcqsCount = 0;
        var poolMcqs = [];
        var mcqSetNameById = {};
        for (var sIdx = 0; sIdx < sets.length; sIdx++) {
          var sObj = sets[sIdx];
          var sMcqs = Array.isArray(sObj.mcqs) ? sObj.mcqs : [];
          allMcqsCount += sMcqs.length;
          for (var mIdx = 0; mIdx < sMcqs.length; mIdx++) {
            mcqSetNameById[sMcqs[mIdx].id] = sObj.name;
            if (state.mcqSetFilter === 'ALL' || sObj.id === state.mcqSetFilter) {
              poolMcqs.push(sMcqs[mIdx]);
            }
          }
        }

        var orderedMcqs = getSortedMcqList(poolMcqs);

        var mcqOnlyCount = 0;
        var answeredCount = 0;
        var correctCount = 0;
        for (var i = 0; i < orderedMcqs.length; i++) {
          var m = orderedMcqs[i];
          if (m.type !== 'blank') {
            mcqOnlyCount++;
            if (Object.prototype.hasOwnProperty.call(state.mcqSelections, m.id)) {
              answeredCount++;
              if (state.mcqSelections[m.id] === m.correctIndex) correctCount++;
            }
          }
        }

        document.getElementById('mcq-modal-title').textContent =
          subj.name + ' — ' + (activeSet ? activeSet.name : 'All 1 Mark Questions');
        document.getElementById('mcq-modal-subtitle').textContent =
          orderedMcqs.length + ' Questions (1 Mark) • MCQ Score: ' + correctCount + ' / ' + mcqOnlyCount +
          ' (' + answeredCount + ' answered)';

        var modeBtn = document.getElementById('btn-toggle-mcq-mode');
        modeBtn.textContent = state.mcqAnswerKeyMode ? 'Mode: Answer Key (All Shown)' : 'Mode: Interactive Quiz';
        modeBtn.className = state.mcqAnswerKeyMode ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';

        var subbar = document.getElementById('mcq-subbar');
        subbar.innerHTML = '';

        // Row 1: Named MCQ Sets + All MCQs picker
        var setRow = document.createElement('div');
        setRow.className = 'filter-pills-row';

        var allSetPill = document.createElement('button');
        allSetPill.type = 'button';
        allSetPill.className = 'filter-pill' + (state.mcqSetFilter === 'ALL' ? ' active' : '');
        allSetPill.textContent = 'All 1 Mark (' + allMcqsCount + ')';
        allSetPill.addEventListener('click', function () {
          state.mcqSetFilter = 'ALL';
          state.mcqChapterFilter = 'ALL';
          renderMcqModal();
        });
        setRow.appendChild(allSetPill);

        for (var st = 0; st < sets.length; st++) {
          (function (setObj) {
            var sPill = document.createElement('button');
            sPill.type = 'button';
            sPill.className = 'filter-pill' + (state.mcqSetFilter === setObj.id ? ' active' : '');
            sPill.textContent = setObj.name + ' (' + (setObj.mcqs ? setObj.mcqs.length : 0) + ')';
            if (setObj.note) sPill.title = setObj.note;
            sPill.addEventListener('click', function () {
              state.mcqSetFilter = setObj.id;
              state.mcqChapterFilter = 'ALL';
              renderMcqModal();
            });
            setRow.appendChild(sPill);
          })(sets[st]);
        }
        subbar.appendChild(setRow);

        if (activeSet && activeSet.note) {
          var noteBanner = document.createElement('div');
          noteBanner.style.cssText = 'margin-top:0.45rem; font-size:0.84rem; color:var(--text-muted); font-style:italic;';
          noteBanner.textContent = activeSet.note;
          subbar.appendChild(noteBanner);
        }

        // Row 2: Chapter filter pills within active set / All MCQs
        var chapters = ['ALL'];
        for (var c = 0; c < orderedMcqs.length; c++) {
          var ch = orderedMcqs[c].chapter || 'General';
          if (chapters.indexOf(ch) === -1) chapters.push(ch);
        }

        var pillsRow = document.createElement('div');
        pillsRow.className = 'filter-pills-row';
        pillsRow.style.marginTop = '0.45rem';
        for (var p = 0; p < chapters.length; p++) {
          (function (chName) {
            var pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'filter-pill' + (state.mcqChapterFilter === chName ? ' active' : '');
            pill.textContent = chName === 'ALL' ? 'All Chapters (' + orderedMcqs.length + ')' : chName;
            pill.addEventListener('click', function () {
              state.mcqChapterFilter = chName;
              renderMcqModal();
            });
            pillsRow.appendChild(pill);
          })(chapters[p]);
        }
        subbar.appendChild(pillsRow);

        var bodyEl = document.getElementById('mcq-modal-body');
        bodyEl.innerHTML = '';

        var visibleMcqs = orderedMcqs.filter(function (mcq) {
          return state.mcqChapterFilter === 'ALL' || (mcq.chapter || 'General') === state.mcqChapterFilter;
        });

        if (visibleMcqs.length === 0) {
          var empty = document.createElement('div');
          empty.className = 'empty-box';
          empty.innerHTML = '<h4>No 1 Mark questions added yet</h4><p>Upload MCQs or fill-in-the-blank questions for ' + escapeHtml(subj.name) + ' to practice here.</p>';
          bodyEl.appendChild(empty);
          return;
        }

        for (var j = 0; j < visibleMcqs.length; j++) {
          var mcq = visibleMcqs[j];
          var card = document.createElement('div');
          card.className = 'mcq-item-card';

          var head = document.createElement('div');
          head.className = 'qa-item-head';

          var isBlank = mcq.type === 'blank';
          var qHtml = formatInlineMarkdown(mcq.question);
          if (isBlank) {
            var acceptedList = Array.isArray(mcq.acceptedAnswers) ? mcq.acceptedAnswers : [];
            var filledText = acceptedList.join(' / ') || '—';
            if (/_{3,}/.test(qHtml)) {
              qHtml = qHtml.replace(/_{3,}/g, '<span class="blank-filled-inline">' + escapeHtml(filledText) + '</span>');
            } else {
              qHtml += ' <span class="blank-filled-inline">' + escapeHtml(filledText) + '</span>';
            }
          }

          var qWrap = document.createElement('div');
          qWrap.className = 'qa-question-wrap';
          qWrap.innerHTML =
            '<span class="q-number-badge ' + (isBlank ? 'blank' : 'mcq') + '">' + (isBlank ? 'BLANK ' : 'MCQ ') + (j + 1) + '</span>' +
            '<div class="qa-question-text">' + qHtml + '</div>';

          var metaRight = document.createElement('div');
          metaRight.className = 'qa-item-actions';

          if (state.mcqSetFilter === 'ALL' && sets.length > 1 && mcqSetNameById[mcq.id]) {
            var setTag = document.createElement('span');
            setTag.className = 'count-pill pill-mcq';
            setTag.textContent = mcqSetNameById[mcq.id];
            metaRight.appendChild(setTag);
          }

          var chTag = document.createElement('span');
          chTag.className = 'count-pill ' + (isPriorityExamChapter(mcq.chapter) ? 'pill-imp' : 'pill-mcq');
          chTag.textContent = mcq.chapter || 'General';
          metaRight.appendChild(chTag);

          if (!isReadOnly()) {
            (function (itemId) {
              var delCtrl = createTwoStepDeleteControl({
                key: 'del_mcq_' + itemId,
                idleLabel: 'Delete',
                confirmLabel: 'Confirm',
                onConfirm: function () {
                  deleteMcqItem(subj.id, itemId);
                }
              });
              delCtrl.classList.add('admin-only');
              metaRight.appendChild(delCtrl);
            })(mcq.id);
          }

          head.appendChild(qWrap);
          head.appendChild(metaRight);
          card.appendChild(head);

          var showFeedback = false;
          if (isBlank) {
            showFeedback = true;
          } else {
            var hasAnswered = Object.prototype.hasOwnProperty.call(state.mcqSelections, mcq.id);
            var chosenIdx = hasAnswered ? state.mcqSelections[mcq.id] : -1;
            showFeedback = state.mcqAnswerKeyMode || hasAnswered;

            var optsWrap = document.createElement('div');
            optsWrap.className = 'mcq-options';

            for (var o = 0; o < mcq.options.length; o++) {
              (function (mcqObj, optIdx, optText) {
                var optBtn = document.createElement('button');
                optBtn.type = 'button';
                optBtn.className = 'mcq-option-btn';

                if (showFeedback) {
                  if (optIdx === mcqObj.correctIndex) {
                    optBtn.classList.add('opt-correct');
                  } else if (hasAnswered && optIdx === chosenIdx) {
                    optBtn.classList.add('opt-wrong');
                  }
                }

                var keyLetter = String.fromCharCode(65 + optIdx);
                optBtn.innerHTML =
                  '<span class="mcq-opt-key">' + keyLetter + '</span>' +
                  '<span>' + formatInlineMarkdown(optText) + '</span>';

                optBtn.addEventListener('click', function () {
                  if (state.mcqAnswerKeyMode) return;
                  state.mcqSelections[mcqObj.id] = optIdx;
                  renderMcqModal();
                });

                optsWrap.appendChild(optBtn);
              })(mcq, o, mcq.options[o]);
            }
            card.appendChild(optsWrap);
          }

          if (showFeedback && mcq.explanation) {
            var expBox = document.createElement('div');
            expBox.className = 'mcq-explanation';
            expBox.innerHTML = '<strong>Explanation:</strong> ' + formatInlineMarkdown(mcq.explanation);
            card.appendChild(expBox);
          }

          bodyEl.appendChild(card);
        }
      }

      /* ----------------------------------------------------------------------
         11. INLINE MCQ RENDERING, FIGURES, AI ALERTS & LIGHTBOX ZOOM
         ---------------------------------------------------------------------- */
      function buildInlineMcqBody(mcqObj, revealAll, onRerender) {
        var wrap = document.createElement('div');
        var hasAnswered = Object.prototype.hasOwnProperty.call(state.mcqSelections, mcqObj.id);
        var chosenIdx = hasAnswered ? state.mcqSelections[mcqObj.id] : -1;
        var showFeedback = Boolean(revealAll) || hasAnswered;

        var optsWrap = document.createElement('div');
        optsWrap.className = 'mcq-options';

        for (var o = 0; o < mcqObj.options.length; o++) {
          (function (optIdx, optText) {
            var optBtn = document.createElement('button');
            optBtn.type = 'button';
            optBtn.className = 'mcq-option-btn';

            if (showFeedback) {
              if (optIdx === mcqObj.correctIndex) {
                optBtn.classList.add('opt-correct');
              } else if (hasAnswered && optIdx === chosenIdx) {
                optBtn.classList.add('opt-wrong');
              }
            }

            var keyLetter = String.fromCharCode(65 + optIdx);
            optBtn.innerHTML =
              '<span class="mcq-opt-key">' + keyLetter + '</span>' +
              '<span>' + formatInlineMarkdown(optText) + '</span>';

            optBtn.addEventListener('click', function () {
              if (revealAll) return;
              state.mcqSelections[mcqObj.id] = optIdx;
              if (onRerender) onRerender();
            });

            optsWrap.appendChild(optBtn);
          })(o, mcqObj.options[o]);
        }
        wrap.appendChild(optsWrap);

        if (showFeedback && mcqObj.explanation) {
          var expBox = document.createElement('div');
          expBox.className = 'mcq-explanation';
          expBox.innerHTML = '<strong>Explanation:</strong> ' + formatInlineMarkdown(mcqObj.explanation);
          wrap.appendChild(expBox);
        }
        return wrap;
      }

      function findTargetItem(target) {
        if (!target) return null;
        var subj = findSubject(target.subjectId);
        if (!subj) return null;
        if (target.kind === 'qa') {
          var asgn = findAssignment(subj, target.assignmentId);
          if (!asgn) return null;
          for (var i = 0; i < asgn.items.length; i++) {
            if (asgn.items[i].id === target.itemId) return asgn.items[i];
          }
        } else if (target.kind === 'imp') {
          for (var j = 0; j < subj.imps.length; j++) {
            if (subj.imps[j].id === target.itemId) return subj.imps[j];
          }
        }
        return null;
      }

      function toggleInlineFigureUploader(kind, subjectId, assignmentId, itemId, prefillCaption) {
        var cur = state.activeFigureTarget;
        if (cur && cur.itemId === itemId && !prefillCaption) {
          state.activeFigureTarget = null;
        } else {
          state.activeFigureTarget = {
            kind: kind,
            subjectId: subjectId,
            assignmentId: assignmentId,
            itemId: itemId,
            prefillCaption: prefillCaption || ''
          };
        }
        if (kind === 'qa') renderAssignmentModal();
        else if (kind === 'imp') renderImpModal();
      }

      /* ----------------------------------------------------------------------
         LOCAL GITHUB REPO FOLDER SYNC (File System Access API on localhost)
         Saves Ctrl+V screenshots directly into your repo's `images/` folder!
         ---------------------------------------------------------------------- */
      var repoDirHandle = null;

      function updateRepoSyncButtonUI() {
        var btn = document.getElementById('btn-sync-repo');
        if (!btn) return;
        if (repoDirHandle) {
          btn.textContent = 'Repo Synced: ' + repoDirHandle.name;
          btn.className = 'btn btn-primary btn-sm admin-only';
        } else {
          btn.textContent = 'Connect Repo Folder';
          btn.className = 'btn btn-secondary btn-sm admin-only';
        }
      }

      function connectRepoFolder() {
        if (!window.showDirectoryPicker) {
          showToast('Folder sync requires Chrome/Edge on localhost. Use Export .zip instead!', 4500);
          return;
        }
        window.showDirectoryPicker({ mode: 'readwrite' }).then(function (dirHandle) {
          repoDirHandle = dirHandle;
          updateRepoSyncButtonUI();
          showToast('Connected to "' + dirHandle.name + '"! Pasted images will save straight to images/.', 4000);
        }).catch(function () {
          // User cancelled folder picker
        });
      }

      function saveImageFileToConnectedRepo(relPath, blob) {
        if (!repoDirHandle) return Promise.resolve(false);
        var fileName = relPath.replace(/^images\//, '');
        return repoDirHandle.getDirectoryHandle('images', { create: true })
          .then(function (imagesDir) {
            return imagesDir.getFileHandle(fileName, { create: true });
          })
          .then(function (fileHandle) {
            return fileHandle.createWritable();
          })
          .then(function (writable) {
            return writable.write(blob).then(function () {
              return writable.close();
            });
          })
          .then(function () {
            return true;
          })
          .catch(function () {
            return false;
          });
      }

      function dataUrlToBlob(dataUrl) {
        var parts = dataUrl.split(',');
        var mimeMatch = parts[0].match(/:(.*?);/);
        var mime = mimeMatch ? mimeMatch[1] : 'image/png';
        var bstr = atob(parts[1]);
        var n = bstr.length;
        var u8arr = new Uint8Array(n);
        while (n--) {
          u8arr[n] = bstr.charCodeAt(n);
        }
        return new Blob([u8arr], { type: mime });
      }

      function processImageFileToDataUrl(file, callback) {
        var reader = new FileReader();
        reader.onload = function (ev) {
          var rawUrl = ev.target.result;
          var img = new Image();
          img.onload = function () {
            var maxDim = 1500;
            var w = img.width;
            var h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w > h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }
            var canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            var ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            var compressed = canvas.toDataURL('image/webp', 0.85);
            if (compressed.indexOf('data:image/webp') !== 0) {
              compressed = canvas.toDataURL('image/jpeg', 0.85);
            }
            callback(compressed);
          };
          img.onerror = function () {
            callback(rawUrl);
          };
          img.src = rawUrl;
        };
        reader.readAsDataURL(file);
      }

      function attachFigureToTarget(target, dataUrl, captionText, neededIdxToClear) {
        var item = findTargetItem(target);
        if (!item) return;
        if (!Array.isArray(item.figures)) item.figures = [];

        var figId = 'fig_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        var ext = dataUrl.indexOf('data:image/webp') === 0 ? 'webp' : (dataUrl.indexOf('data:image/png') === 0 ? 'png' : 'jpg');
        var relPath = 'images/' + figId + '.' + ext;

        function finalizeAttachment(finalUrl, savedToDisk) {
          item.figures.push({
            id: figId,
            dataUrl: finalUrl,
            caption: String(captionText || '').trim()
          });
          if (typeof neededIdxToClear === 'number' && Array.isArray(item.neededFigures)) {
            item.neededFigures.splice(neededIdxToClear, 1);
          } else if (Array.isArray(item.neededFigures) && item.neededFigures.length > 0 && captionText) {
            var capLower = captionText.toLowerCase();
            item.neededFigures = item.neededFigures.filter(function (nf) {
              return nf.toLowerCase() !== capLower;
            });
          }
          persistData();
          state.activeFigureTarget = null;
          if (target.kind === 'qa') renderAssignmentModal();
          else if (target.kind === 'imp') renderImpModal();
          showToast(savedToDisk
            ? ('Saved directly to ' + relPath + ' in your repo!')
            : 'Figure attached! Click Export .zip when ready to publish.');
        }

        if (repoDirHandle && dataUrl.indexOf('data:image/') === 0) {
          var blob = dataUrlToBlob(dataUrl);
          saveImageFileToConnectedRepo(relPath, blob).then(function (ok) {
            if (ok) {
              finalizeAttachment(relPath, true);
            } else {
              finalizeAttachment(dataUrl, false);
            }
          });
        } else {
          finalizeAttachment(dataUrl, false);
        }
      }

      function deleteFigureFromItem(kind, subjectId, assignmentId, itemId, figId) {
        var item = findTargetItem({ kind: kind, subjectId: subjectId, assignmentId: assignmentId, itemId: itemId });
        if (!item || !Array.isArray(item.figures)) return;
        item.figures = item.figures.filter(function (f) { return f.id !== figId; });
        persistData();
        if (kind === 'qa') renderAssignmentModal();
        else if (kind === 'imp') renderImpModal();
        showToast('Figure removed.');
      }

      function openFigureLightbox(src, caption) {
        var lb = document.getElementById('figure-lightbox');
        var img = document.getElementById('lightbox-img');
        var cap = document.getElementById('lightbox-caption');
        if (!lb || !img) return;
        img.src = src;
        if (cap) cap.textContent = caption || 'Study Figure';
        lb.classList.add('open');
      }

      function closeFigureLightbox() {
        var lb = document.getElementById('figure-lightbox');
        if (lb) lb.classList.remove('open');
      }

      function appendFiguresAndAlerts(cardEl, item, kind, subjectId, assignmentId) {
        // 1. Render Attached Figures Gallery (Visible to both Creator & Students)
        if (Array.isArray(item.figures) && item.figures.length > 0) {
          var grid = document.createElement('div');
          grid.className = 'qa-figures-grid';

          for (var f = 0; f < item.figures.length; f++) {
            (function (fig) {
              var figCard = document.createElement('div');
              figCard.className = 'qa-figure-card';

              var imgEl = document.createElement('img');
              imgEl.className = 'qa-figure-img';
              imgEl.src = fig.dataUrl;
              imgEl.alt = fig.caption || 'Attached diagram';
              imgEl.setAttribute('tabindex', '0');
              imgEl.setAttribute('role', 'button');
              imgEl.setAttribute('aria-label', (fig.caption || 'Diagram') + ' — press Enter to zoom');
              imgEl.addEventListener('click', function () {
                openFigureLightbox(fig.dataUrl, fig.caption);
              });
              imgEl.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openFigureLightbox(fig.dataUrl, fig.caption);
                }
              });
              figCard.appendChild(imgEl);

              var bar = document.createElement('div');
              bar.className = 'qa-figure-bar';

              var capSpan = document.createElement('span');
              capSpan.className = 'qa-figure-caption';
              capSpan.textContent = fig.caption || 'Figure (click image to zoom)';
              bar.appendChild(capSpan);

              if (!isReadOnly()) {
                var delFig = createTwoStepDeleteControl({
                  key: 'del_fig_' + fig.id,
                  idleLabel: 'Remove Figure',
                  confirmLabel: 'Confirm',
                  onConfirm: function () {
                    deleteFigureFromItem(kind, subjectId, assignmentId, item.id, fig.id);
                  }
                });
                delFig.classList.add('admin-only');
                bar.appendChild(delFig);
              }

              figCard.appendChild(bar);
              grid.appendChild(figCard);
            })(item.figures[f]);
          }
          cardEl.appendChild(grid);
        }

        // 2. Creator-Only AI "Figure Needed" Missing-Diagram Alerts
        if (!isReadOnly() && Array.isArray(item.neededFigures) && item.neededFigures.length > 0) {
          for (var n = 0; n < item.neededFigures.length; n++) {
            (function (nfIdx, nfDesc) {
              var alertBox = document.createElement('div');
              alertBox.className = 'figure-needed-alert admin-only';

              var txt = document.createElement('span');
              txt.className = 'figure-needed-text';
              txt.innerHTML = '<strong>Missing Figure Requested:</strong> ' + escapeHtml(nfDesc);

              var btns = document.createElement('div');
              btns.style.display = 'flex';
              btns.style.gap = '0.45rem';

              var attachBtn = document.createElement('button');
              attachBtn.type = 'button';
              attachBtn.className = 'btn btn-primary btn-sm';
              attachBtn.textContent = 'Attach / Paste Image';
              attachBtn.addEventListener('click', function () {
                toggleInlineFigureUploader(kind, subjectId, assignmentId, item.id, nfDesc);
              });

              var dismissBtn = document.createElement('button');
              dismissBtn.type = 'button';
              dismissBtn.className = 'btn btn-secondary btn-sm';
              dismissBtn.textContent = 'Dismiss';
              dismissBtn.addEventListener('click', function () {
                item.neededFigures.splice(nfIdx, 1);
                persistData();
                if (kind === 'qa') renderAssignmentModal();
                else if (kind === 'imp') renderImpModal();
              });

              btns.appendChild(attachBtn);
              btns.appendChild(dismissBtn);
              alertBox.appendChild(txt);
              alertBox.appendChild(btns);
              cardEl.appendChild(alertBox);
            })(n, item.neededFigures[n]);
          }
        }

        // 3. Creator-Only Inline Dropzone / Clipboard Paste Uploader
        var activeTgt = state.activeFigureTarget;
        if (!isReadOnly() && activeTgt && activeTgt.itemId === item.id) {
          var dropzone = document.createElement('div');
          dropzone.className = 'inline-figure-dropzone admin-only';

          var topRow = document.createElement('div');
          topRow.className = 'inline-figure-dropzone-top';
          topRow.innerHTML = '<span>Paste Screenshot (Ctrl+V / Cmd+V) anywhere right now, or choose an image file:</span>';

          var closeDzBtn = document.createElement('button');
          closeDzBtn.type = 'button';
          closeDzBtn.className = 'btn btn-secondary btn-sm';
          closeDzBtn.textContent = 'Cancel';
          closeDzBtn.addEventListener('click', function () {
            state.activeFigureTarget = null;
            if (kind === 'qa') renderAssignmentModal();
            else if (kind === 'imp') renderImpModal();
          });
          topRow.appendChild(closeDzBtn);

          var controls = document.createElement('div');
          controls.className = 'inline-figure-controls';

          var capInput = document.createElement('input');
          capInput.type = 'text';
          capInput.id = 'active-figure-caption-input';
          capInput.className = 'form-control';
          capInput.placeholder = 'Optional figure caption (e.g., Fig 1: JVM Architecture)';
          capInput.value = activeTgt.prefillCaption || '';

          var fileInput = document.createElement('input');
          fileInput.type = 'file';
          fileInput.accept = 'image/*';
          fileInput.className = 'hidden';
          fileInput.addEventListener('change', function (e) {
            var f = e.target.files && e.target.files[0];
            if (!f) return;
            processImageFileToDataUrl(f, function (dataUrl) {
              attachFigureToTarget(activeTgt, dataUrl, capInput.value);
            });
          });

          var chooseBtn = document.createElement('button');
          chooseBtn.type = 'button';
          chooseBtn.className = 'btn btn-primary btn-sm';
          chooseBtn.textContent = 'Choose Image File...';
          chooseBtn.addEventListener('click', function () {
            fileInput.click();
          });

          controls.appendChild(capInput);
          controls.appendChild(chooseBtn);
          controls.appendChild(fileInput);

          dropzone.appendChild(topRow);
          dropzone.appendChild(controls);
          cardEl.appendChild(dropzone);
        }
      }

      /* ----------------------------------------------------------------------
         12. UPLOAD MODAL & CONTENT MUTATIONS
         ---------------------------------------------------------------------- */
      function openUploadModal(preselectSubjectId, preselectType, preselectAsgnId) {
        if (isReadOnly()) return;

        var subjSelect = document.getElementById('upload-subject-select');
        var typeSelect = document.getElementById('upload-type-select');
        var rawTextarea = document.getElementById('upload-raw-text');
        var chapterInput = document.getElementById('upload-chapter-input');
        var newSubjName = document.getElementById('new-subject-name');
        var newSubjCode = document.getElementById('new-subject-code');
        var newAsgnTitle = document.getElementById('new-assignment-title');
        var newMcqSetName = document.getElementById('new-mcq-set-name');
        var newMcqSetNote = document.getElementById('new-mcq-set-note');
        var renamePanel = document.getElementById('rename-mcq-set-panel');

        rawTextarea.value = '';
        chapterInput.value = '';
        newSubjName.value = '';
        newSubjCode.value = '';
        newAsgnTitle.value = '';
        if (newMcqSetName) newMcqSetName.value = '';
        if (newMcqSetNote) newMcqSetNote.value = '';
        if (renamePanel) renamePanel.classList.add('hidden');

        subjSelect.innerHTML = '';
        for (var i = 0; i < state.data.length; i++) {
          var opt = document.createElement('option');
          opt.value = state.data[i].id;
          opt.textContent = state.data[i].name + (state.data[i].code ? ' (' + state.data[i].code + ')' : '');
          subjSelect.appendChild(opt);
        }
        var newOpt = document.createElement('option');
        newOpt.value = '__NEW__';
        newOpt.textContent = '+ Create New Subject...';
        subjSelect.appendChild(newOpt);

        if (preselectSubjectId && findSubject(preselectSubjectId)) {
          subjSelect.value = preselectSubjectId;
        } else if (state.data.length > 0) {
          subjSelect.value = state.data[0].id;
        } else {
          subjSelect.value = '__NEW__';
        }

        typeSelect.value = preselectType || 'assignment';
        syncUploadModalFields(preselectAsgnId);
        openModal('upload-modal');
      }

      function syncUploadModalFields(preselectAsgnId) {
        var subjVal = document.getElementById('upload-subject-select').value;
        var typeVal = document.getElementById('upload-type-select').value;

        var newSubjFields = document.getElementById('new-subject-fields');
        var asgnFields = document.getElementById('assignment-target-fields');
        var mcqSetFields = document.getElementById('mcq-set-target-fields');
        var chapterFields = document.getElementById('chapter-target-fields');
        var asgnSelect = document.getElementById('upload-assignment-select');
        var newAsgnGroup = document.getElementById('new-assignment-title-group');
        var rawTextarea = document.getElementById('upload-raw-text');

        newSubjFields.classList.toggle('hidden', subjVal !== '__NEW__');

        if (typeVal === 'assignment') {
          asgnFields.classList.remove('hidden');
          if (mcqSetFields) mcqSetFields.classList.add('hidden');
          chapterFields.classList.add('hidden');
          rawTextarea.placeholder =
            'Q1: What is a deadlock in Operating Systems?\n' +
            'Answer: A deadlock is a state where a set of processes are blocked because each process holds a resource and waits for another resource held by another process.\n\n' +
            'Q2: State the four necessary conditions for deadlock.\n' +
            'Answer:\n' +
            '- Mutual Exclusion\n' +
            '- Hold and Wait\n' +
            '- No Preemption\n' +
            '- Circular Wait';

          asgnSelect.innerHTML = '';
          var subj = findSubject(subjVal);
          if (subj) {
            for (var i = 0; i < subj.assignments.length; i++) {
              var opt = document.createElement('option');
              opt.value = subj.assignments[i].id;
              opt.textContent = subj.assignments[i].title + ' (' + subj.assignments[i].items.length + ' Q&As)';
              asgnSelect.appendChild(opt);
            }
          }
          var newAsgnOpt = document.createElement('option');
          newAsgnOpt.value = '__NEW__';
          newAsgnOpt.textContent = '+ Create New Assignment...';
          asgnSelect.appendChild(newAsgnOpt);

          if (preselectAsgnId) {
            asgnSelect.value = preselectAsgnId;
          } else if (subj && subj.assignments.length > 0) {
            asgnSelect.value = subj.assignments[0].id;
          } else {
            asgnSelect.value = '__NEW__';
          }

          newAsgnGroup.classList.toggle('hidden', asgnSelect.value !== '__NEW__');
        } else if (typeVal === 'imp') {
          asgnFields.classList.add('hidden');
          if (mcqSetFields) mcqSetFields.classList.add('hidden');
          chapterFields.classList.remove('hidden');
          rawTextarea.placeholder =
            'Q1: Explain the difference between paging and segmentation.\n' +
            'Answer: Paging divides logical memory into fixed-size pages, whereas segmentation divides memory into variable-size logical segments.\n\n' +
            'Q2: Define thrashing.\n' +
            'Answer: Thrashing occurs when a system spends more time swapping pages in and out than executing actual instructions.';
        } else {
          asgnFields.classList.add('hidden');
          if (mcqSetFields) mcqSetFields.classList.remove('hidden');
          chapterFields.classList.remove('hidden');
          syncMcqSetSelectFields();
          rawTextarea.placeholder =
            'Q1: Which scheduling algorithm can suffer from convoy effect?\n' +
            'A) Round Robin\n' +
            'B) First-Come, First-Served (FCFS)\n' +
            'C) Shortest Remaining Time First\n' +
            'D) Priority Scheduling\n' +
            'Answer: B\n' +
            'Explanation: In FCFS, short CPU bursts wait behind one long CPU-bound process.';
        }
      }

      function syncMcqSetSelectFields(preselectSetId) {
        var subjVal = document.getElementById('upload-subject-select').value;
        var setSelect = document.getElementById('upload-mcq-set-select');
        if (!setSelect) return;

        var prevVal = preselectSetId || setSelect.value;
        setSelect.innerHTML = '';

        var subj = findSubject(subjVal);
        var sets = getSubjectMcqSets(subj);
        for (var i = 0; i < sets.length; i++) {
          var opt = document.createElement('option');
          opt.value = sets[i].id;
          opt.textContent = sets[i].name + ' (' + (sets[i].mcqs ? sets[i].mcqs.length : 0) + ' MCQs)';
          setSelect.appendChild(opt);
        }

        var newSetOpt = document.createElement('option');
        newSetOpt.value = '__NEW__';
        newSetOpt.textContent = '+ Create New MCQ Set...';
        setSelect.appendChild(newSetOpt);

        if (preselectSetId && findMcqSet(subj, preselectSetId)) {
          setSelect.value = preselectSetId;
        } else if (prevVal && prevVal !== '__NEW__' && findMcqSet(subj, prevVal)) {
          setSelect.value = prevVal;
        } else if (sets.length > 0) {
          setSelect.value = sets[0].id;
        } else {
          setSelect.value = '__NEW__';
        }

        toggleMcqSetNewFields();
      }

      function toggleMcqSetNewFields() {
        var setSelect = document.getElementById('upload-mcq-set-select');
        var newSetFields = document.getElementById('new-mcq-set-fields');
        var newSetNoteGroup = document.getElementById('new-mcq-set-note-group');
        var renameBtn = document.getElementById('btn-rename-mcq-set');
        var renamePanel = document.getElementById('rename-mcq-set-panel');
        if (!setSelect) return;

        var isNew = setSelect.value === '__NEW__';
        if (newSetFields) newSetFields.classList.toggle('hidden', !isNew);
        if (newSetNoteGroup) newSetNoteGroup.classList.toggle('hidden', !isNew);
        if (renameBtn) renameBtn.classList.toggle('hidden', isNew);
        if (isNew && renamePanel) renamePanel.classList.add('hidden');
      }

      function handleUploadSubmit(e) {
        e.preventDefault();
        if (isReadOnly()) return;

        var subjVal = document.getElementById('upload-subject-select').value;
        var typeVal = document.getElementById('upload-type-select').value;
        var rawText = document.getElementById('upload-raw-text').value.trim();

        if (!rawText) {
          showToast('Please paste content before submitting.');
          return;
        }

        var targetSubj = null;
        if (subjVal === '__NEW__') {
          var sName = document.getElementById('new-subject-name').value.trim();
          var sCode = document.getElementById('new-subject-code').value.trim();
          if (!sName) {
            showToast('Please enter a name for the new subject.');
            return;
          }
          targetSubj = {
            id: 'subj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            name: sName,
            code: sCode,
            assignments: [],
            imps: [],
            mcqSets: []
          };
          state.data.push(targetSubj);
        } else {
          targetSubj = findSubject(subjVal);
        }

        if (!targetSubj) return;

        if (typeVal === 'assignment') {
          var parsedQas = parseQaBlocks(rawText);
          if (parsedQas.length === 0) {
            showToast('Could not detect any Q&A blocks. Start questions with "Q1:" and answers with "Answer:".');
            return;
          }

          var asgnVal = document.getElementById('upload-assignment-select').value;
          var targetAsgn = null;
          if (asgnVal === '__NEW__') {
            var aTitle = document.getElementById('new-assignment-title').value.trim();
            if (!aTitle) {
              aTitle = 'Assignment ' + (targetSubj.assignments.length + 1);
            }
            targetAsgn = {
              id: 'asgn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              title: aTitle,
              items: []
            };
            targetSubj.assignments.push(targetAsgn);
          } else {
            targetAsgn = findAssignment(targetSubj, asgnVal);
          }

          if (!targetAsgn) return;
          for (var i = 0; i < parsedQas.length; i++) {
            targetAsgn.items.push(parsedQas[i]);
          }

          persistData();
          closeModal('upload-modal');
          renderDashboard();
          showToast('Added ' + parsedQas.length + ' Q&A(s) to ' + targetSubj.name + ' → ' + targetAsgn.title + '.');
        } else if (typeVal === 'imp') {
          var parsedImps = parseQaBlocks(rawText);
          if (parsedImps.length === 0) {
            showToast('Could not detect any IMP Q&A blocks.');
            return;
          }
          var impChapter = document.getElementById('upload-chapter-input').value.trim() || 'General';
          for (var j = 0; j < parsedImps.length; j++) {
            parsedImps[j].chapter = impChapter;
            targetSubj.imps.push(parsedImps[j]);
          }

          persistData();
          closeModal('upload-modal');
          renderDashboard();
          showToast('Added ' + parsedImps.length + ' IMP question(s) to ' + targetSubj.name + '.');
        } else {
          var parsedMcqs = parseMcqBlocks(rawText);
          if (parsedMcqs.length === 0) {
            showToast('Could not detect MCQs. Include Q1:, options A) B) C) D), and Answer: X.');
            return;
          }
          if (!Array.isArray(targetSubj.mcqSets)) targetSubj.mcqSets = [];
          var setSelectEl = document.getElementById('upload-mcq-set-select');
          var setVal = setSelectEl ? setSelectEl.value : '__NEW__';
          var targetSet = null;

          if (setVal === '__NEW__') {
            var setName = (document.getElementById('new-mcq-set-name').value || '').trim();
            if (!setName) {
              setName = targetSubj.mcqSets.length === 0 ? 'Question Bank' : ('MCQ Set ' + (targetSubj.mcqSets.length + 1));
            }
            var setNote = (document.getElementById('new-mcq-set-note').value || '').trim();
            targetSet = {
              id: 'mcqset_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              name: setName,
              note: setNote,
              mcqs: []
            };
            targetSubj.mcqSets.push(targetSet);
          } else {
            targetSet = findMcqSet(targetSubj, setVal);
          }

          if (!targetSet) return;
          var mcqChapter = document.getElementById('upload-chapter-input').value.trim() || 'General';
          for (var k = 0; k < parsedMcqs.length; k++) {
            parsedMcqs[k].chapter = mcqChapter;
            targetSet.mcqs.push(parsedMcqs[k]);
          }

          persistData();
          closeModal('upload-modal');
          renderDashboard();
          showToast('Added ' + parsedMcqs.length + ' MCQ(s) to ' + targetSubj.name + ' → ' + targetSet.name + '.');
        }
      }

      function deleteSubject(subjectId) {
        if (isReadOnly()) return;
        state.data = state.data.filter(function (s) { return s.id !== subjectId; });
        persistData();
        renderDashboard();
        showToast('Subject deleted.');
      }

      function deleteAssignment(subjectId, assignmentId) {
        if (isReadOnly()) return;
        var subj = findSubject(subjectId);
        if (!subj) return;
        subj.assignments = subj.assignments.filter(function (a) { return a.id !== assignmentId; });
        persistData();
        renderDashboard();
        showToast('Assignment deleted.');
      }

      function deleteQaItem(subjectId, assignmentId, itemId) {
        if (isReadOnly()) return;
        var subj = findSubject(subjectId);
        var asgn = findAssignment(subj, assignmentId);
        if (!asgn) return;
        asgn.items = asgn.items.filter(function (q) { return q.id !== itemId; });
        persistData();
        renderDashboard();
        renderAssignmentModal();
        showToast('Question deleted.');
      }

      function deleteImpItem(subjectId, impId) {
        if (isReadOnly()) return;
        var subj = findSubject(subjectId);
        if (!subj) return;
        subj.imps = subj.imps.filter(function (imp) { return imp.id !== impId; });
        persistData();
        renderDashboard();
        renderImpModal();
        showToast('IMP question deleted.');
      }

      function deleteMcqItem(subjectId, mcqId) {
        if (isReadOnly()) return;
        var subj = findSubject(subjectId);
        if (!subj) return;
        var sets = getSubjectMcqSets(subj);
        for (var i = 0; i < sets.length; i++) {
          if (Array.isArray(sets[i].mcqs)) {
            sets[i].mcqs = sets[i].mcqs.filter(function (m) { return m.id !== mcqId; });
          }
        }
        delete state.mcqSelections[mcqId];
        persistData();
        renderDashboard();
        renderMcqModal();
        showToast('MCQ deleted.');
      }

      /* ----------------------------------------------------------------------
         13. CREATOR PUBLISHING: READY-TO-DEPLOY INDEX.HTML & JSON BACKUP
         ---------------------------------------------------------------------- */
      /* ----------------------------------------------------------------------
         LIGHTWEIGHT ZERO-DEPENDENCY ZIP BUILDER (FOR STATIC HOSTING REPOS)
         Extracts embedded base64 figures into real `images/fig_xxx.webp` files
         and rewrites `dataUrl` to `"images/fig_xxx.webp"` in `index.html`.
         ---------------------------------------------------------------------- */
      var crcTable = (function () {
        var tbl = new Uint32Array(256);
        for (var n = 0; n < 256; n++) {
          var c = n;
          for (var k = 0; k < 8; k++) {
            c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
          }
          tbl[n] = c;
        }
        return tbl;
      })();

      function crc32Bytes(u8) {
        var crc = 0 ^ (-1);
        for (var i = 0; i < u8.length; i++) {
          crc = (crc >>> 8) ^ crcTable[(crc ^ u8[i]) & 0xff];
        }
        return (crc ^ (-1)) >>> 0;
      }

      function dataUrlToUint8Array(dataUrl) {
        var parts = dataUrl.split(',');
        var mimeMatch = parts[0].match(/:(.*?);/);
        var mime = mimeMatch ? mimeMatch[1] : 'image/png';
        var bstr = atob(parts[1]);
        var n = bstr.length;
        var u8 = new Uint8Array(n);
        while (n--) {
          u8[n] = bstr.charCodeAt(n);
        }
        var ext = mime === 'image/webp' ? 'webp' : (mime === 'image/png' ? 'png' : 'jpg');
        return { bytes: u8, ext: ext };
      }

      function buildZipBlob(entries) {
        var enc = new TextEncoder();
        var localChunks = [];
        var centralChunks = [];
        var offset = 0;

        for (var i = 0; i < entries.length; i++) {
          var nameBytes = enc.encode(entries[i].name);
          var dataBytes = entries[i].data;
          var crc = crc32Bytes(dataBytes);

          var lh = new ArrayBuffer(30);
          var lv = new DataView(lh);
          lv.setUint32(0, 0x04034b50, true);
          lv.setUint16(4, 20, true);
          lv.setUint16(6, 0, true);
          lv.setUint16(8, 0, true);
          lv.setUint16(10, 0, true);
          lv.setUint16(12, 0, true);
          lv.setUint32(14, crc, true);
          lv.setUint32(18, dataBytes.length, true);
          lv.setUint32(22, dataBytes.length, true);
          lv.setUint16(26, nameBytes.length, true);
          lv.setUint16(28, 0, true);

          localChunks.push(new Uint8Array(lh), nameBytes, dataBytes);

          var cd = new ArrayBuffer(46);
          var cv = new DataView(cd);
          cv.setUint32(0, 0x02014b50, true);
          cv.setUint16(4, 20, true);
          cv.setUint16(6, 20, true);
          cv.setUint16(8, 0, true);
          cv.setUint16(10, 0, true);
          cv.setUint16(12, 0, true);
          cv.setUint16(14, 0, true);
          cv.setUint32(16, crc, true);
          cv.setUint32(20, dataBytes.length, true);
          cv.setUint32(24, dataBytes.length, true);
          cv.setUint16(28, nameBytes.length, true);
          cv.setUint16(30, 0, true);
          cv.setUint16(32, 0, true);
          cv.setUint16(34, 0, true);
          cv.setUint16(36, 0, true);
          cv.setUint32(38, 0, true);
          cv.setUint32(42, offset, true);

          centralChunks.push(new Uint8Array(cd), nameBytes);
          offset += 30 + nameBytes.length + dataBytes.length;
        }

        var centralSize = 0;
        for (var c = 0; c < centralChunks.length; c++) {
          centralSize += centralChunks[c].length;
        }

        var eocd = new ArrayBuffer(22);
        var ev = new DataView(eocd);
        ev.setUint32(0, 0x06054b50, true);
        ev.setUint16(4, 0, true);
        ev.setUint16(6, 0, true);
        ev.setUint16(8, entries.length, true);
        ev.setUint16(10, entries.length, true);
        ev.setUint32(12, centralSize, true);
        ev.setUint32(16, offset, true);
        ev.setUint16(20, 0, true);

        var allParts = localChunks.concat(centralChunks, [new Uint8Array(eocd)]);
        return new Blob(allParts, { type: 'application/zip' });
      }

      function downloadGitHubZip() {
        if (isReadOnly()) return;
        try {
          var clonedData = JSON.parse(JSON.stringify(state.data));
          var zipEntries = [];
          var extractedCount = 0;

          function extractFiguresFromItem(item) {
            if (!item || !Array.isArray(item.figures)) return;
            for (var f = 0; f < item.figures.length; f++) {
              var fig = item.figures[f];
              if (fig && typeof fig.dataUrl === 'string' && fig.dataUrl.indexOf('data:image/') === 0) {
                var parsed = dataUrlToUint8Array(fig.dataUrl);
                var safeId = (fig.id || ('fig_' + Date.now() + '_' + extractedCount)).replace(/[^a-zA-Z0-9_-]/g, '_');
                var relPath = 'images/' + safeId + '.' + parsed.ext;
                zipEntries.push({ name: relPath, data: parsed.bytes });
                fig.dataUrl = relPath;
                extractedCount++;
              }
            }
          }

          for (var s = 0; s < clonedData.length; s++) {
            var subj = clonedData[s];
            for (var a = 0; a < subj.assignments.length; a++) {
              for (var q = 0; q < subj.assignments[a].items.length; q++) {
                extractFiguresFromItem(subj.assignments[a].items[q]);
              }
            }
            for (var i = 0; i < subj.imps.length; i++) {
              extractFiguresFromItem(subj.imps[i]);
            }
          }

          zipEntries.unshift({
            name: 'data.json',
            data: new TextEncoder().encode(JSON.stringify(clonedData, null, 2))
          });

          var zipBlob = buildZipBlob(zipEntries);
          var url = URL.createObjectURL(zipBlob);
          var link = document.createElement('a');
          link.href = url;
          link.download = 'study-hub-data.zip';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1500);

          showToast('Exported study-hub-data.zip (data.json + ' + extractedCount + ' image(s))!', 4500);
        } catch (err) {
          showToast('ZIP export error: ' + err.message, 4500);
        }
      }

      function downloadBackupJson() {
        if (isReadOnly()) return;
        var blob = new Blob([JSON.stringify(state.data, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = url;
        link.download = 'data.json';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
        showToast('Saved data.json — replace data.json in your repo to publish.');
      }

      function restoreBackupJson(file) {
        if (!file || isReadOnly()) return;
        var reader = new FileReader();
        reader.onload = function (ev) {
          try {
            var parsed = JSON.parse(ev.target.result);
            if (!Array.isArray(parsed)) throw new Error('Invalid backup format');
            state.data = normalizeDataset(parsed);
            persistData();
            renderDashboard();
            showToast('Backup restored (' + state.data.length + ' subjects).');
          } catch (err) {
            showToast('Could not restore JSON: ' + err.message);
          }
        };
        reader.readAsText(file);
      }

      function copyAiPromptFormat() {
        var promptTemplate =
          'Format my study notes or assignment sheet into the exact structure below so I can paste it into my study hub.\n\n' +
          '=== OPTION A: ASSIGNMENT OR IMP Q&As ===\n' +
          'Q1: [Write exact question here]\n' +
          'Answer:\n' +
          '* Definition: [Concise, high-scoring definition]\n' +
          '* Key Points / Working:\n' +
          '  * [Point 1]\n' +
          '  * [Point 2]\n' +
          '```java\n' +
          '// Include code block ONLY if the question asks for a program/syntax\n' +
          '```\n' +
          '```mermaid\n' +
          'graph LR\n' +
          '  A[Step 1] --> B[Step 2]\n' +
          '```\n' +
          '(Note: Use a ```mermaid diagram block whenever a flowchart, block diagram, or architecture is helpful. If a complex hand-drawn or textbook diagram is strictly required, add [FIGURE_NEEDED: short description of diagram] on a new line at the end of the answer.)\n\n' +
          '=== OPTION B: MULTIPLE-CHOICE QUESTIONS (MCQs) ===\n' +
          'Q1: [Question text]\n' +
          'A) [Option A]\n' +
          'B) [Option B]\n' +
          'C) [Option C]\n' +
          'D) [Option D]\n' +
          'Answer: B\n' +
          'Explanation: [1-sentence reason why B is correct]';

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(promptTemplate).then(function () {
            showToast('AI formatting prompt copied! Paste it into your AI chat.');
          }).catch(function () {
            showToast('Could not access clipboard automatically.');
          });
        } else {
          showToast('Clipboard unavailable in this browser context.');
        }
      }

      /* ----------------------------------------------------------------------
         14. MODAL HELPERS & GLOBAL EVENT BINDINGS
         ---------------------------------------------------------------------- */
      function openModal(id) {
        var el = document.getElementById(id);
        if (!el) return;
        el.classList.add('open');
        document.body.classList.add('modal-open');
        if (window.history && window.history.pushState) {
          try {
            var currentState = window.history.state || {};
            if (currentState.openModal !== id) {
              window.history.pushState({ openModal: id }, '');
            }
          } catch (e) {
            // Ignore History API restrictions in sandboxed/blob contexts
          }
        }
      }

      function closeModal(id, fromPopstate) {
        var el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('open');
        if (id === 'assignment-modal') state.activeAsgn = null;
        if (id === 'imp-modal') state.activeImpSubjectId = null;
        if (id === 'mcq-modal') state.activeMcqSubjectId = null;
        if (id === 'assignment-modal' || id === 'imp-modal' || id === 'mcq-modal') {
          state.activeFigureTarget = null;
          clearUrlRouteParams();
        }
        var anyOpen = document.querySelectorAll('.modal-backdrop.open').length > 0;
        if (!anyOpen) {
          document.body.classList.remove('modal-open');
        }
        if (!fromPopstate && window.history && window.history.state && window.history.state.openModal === id) {
          try {
            window.history.back();
          } catch (e) {
            // Ignore in restricted contexts
          }
        }
      }

      function syncUrlParams(paramsObj) {
        if (!window.history || !window.history.replaceState) return;
        if (window.location.protocol === 'blob:' || window.location.protocol === 'about:') return;
        try {
          var url = new URL(window.location.href);
          url.searchParams.delete('mcq');
          url.searchParams.delete('imp');
          url.searchParams.delete('asgn');
          if (paramsObj) {
            Object.keys(paramsObj).forEach(function (k) {
              if (paramsObj[k]) {
                url.searchParams.set(k, paramsObj[k]);
              }
            });
          }
          window.history.replaceState(window.history.state, '', url.pathname + (url.search ? url.search : ''));
        } catch (e) {
          // Ignore SecurityError in sandboxed or blob preview environments
        }
      }

      function clearUrlRouteParams() {
        syncUrlParams(null);
      }

      function handleInitialUrlRoute() {
        var params = new URLSearchParams(window.location.search);
        var hash = window.location.hash.replace('#', '').toLowerCase();

        var mcqTarget = params.get('mcq') || (hash.endsWith('-mcq') ? hash.replace('-mcq', '') : '');
        var impTarget = params.get('imp') || (hash.endsWith('-imp') ? hash.replace('-imp', '') : '');
        var asgnTarget = params.get('asgn') || '';

        if (mcqTarget) {
          var targetLower = mcqTarget.toLowerCase();
          var matchedSubj = state.data.find(function (s) {
            return s.id.toLowerCase() === targetLower || s.name.toLowerCase() === targetLower;
          });
          if (matchedSubj) {
            openMcqReader(matchedSubj.id);
            return;
          }
        }

        if (impTarget) {
          var impLower = impTarget.toLowerCase();
          var matchedImpSubj = state.data.find(function (s) {
            return s.id.toLowerCase() === impLower || s.name.toLowerCase() === impLower;
          });
          if (matchedImpSubj) {
            openImpReader(matchedImpSubj.id);
            return;
          }
        }

        if (asgnTarget) {
          var asgnLower = asgnTarget.toLowerCase();
          for (var i = 0; i < state.data.length; i++) {
            var s = state.data[i];
            var matchedAsgn = s.assignments.find(function (a) {
              return a.id.toLowerCase() === asgnLower || a.title.toLowerCase() === asgnLower;
            });
            if (matchedAsgn) {
              openAssignmentReader(s.id, matchedAsgn.id);
              return;
            }
          }
        }
      }

      function copyDirectReaderLink(label) {
        var linkText = window.location.href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(linkText).then(function () {
            showToast((label || 'Direct link') + ' copied: ' + linkText, 3600);
          }).catch(function () {
            showToast('Link: ' + linkText, 4000);
          });
        } else {
          showToast('Link: ' + linkText, 4000);
        }
      }

      function bindEvents() {
        var searchInput = document.getElementById('global-search');
        var searchClear = document.getElementById('search-clear-btn');

        searchInput.addEventListener('input', function () {
          state.searchQuery = searchInput.value;
          searchClear.classList.toggle('hidden', !state.searchQuery);
          renderDashboard();
        });

        searchClear.addEventListener('click', function () {
          searchInput.value = '';
          state.searchQuery = '';
          searchClear.classList.add('hidden');
          renderDashboard();
          searchInput.focus();
        });

        document.getElementById('btn-theme-toggle').addEventListener('click', toggleTheme);

        // Theme sync buttons inside full-page readers
        var themeSyncBtns = document.querySelectorAll('[data-theme-sync]');
        for (var t = 0; t < themeSyncBtns.length; t++) {
          themeSyncBtns[t].addEventListener('click', toggleTheme);
        }

        // Reader font-size scale switcher buttons (A- / A / A+ / A++)
        var scaleBtns = document.querySelectorAll('.reader-scale-btn');
        for (var s = 0; s < scaleBtns.length; s++) {
          scaleBtns[s].addEventListener('click', function () {
            setReaderScale(this.getAttribute('data-scale'));
          });
        }

        // Collapsible reader header controls toggle (^) / (⌄)
        var collapseBtns = document.querySelectorAll('[data-toggle-reader-controls]');
        for (var c = 0; c < collapseBtns.length; c++) {
          collapseBtns[c].addEventListener('click', toggleReaderControlsCollapsed);
        }

        // Compact / Mini question window density cycler
        var densityBtns = document.querySelectorAll('[data-cycle-density]');
        for (var d = 0; d < densityBtns.length; d++) {
          densityBtns[d].addEventListener('click', cycleReaderDensity);
        }

        var copyAsgnLinkBtn = document.getElementById('btn-copy-asgn-link');
        if (copyAsgnLinkBtn) {
          copyAsgnLinkBtn.addEventListener('click', function () {
            copyDirectReaderLink('Assignment link');
          });
        }

        var copyImpLinkBtn = document.getElementById('btn-copy-imp-link');
        if (copyImpLinkBtn) {
          copyImpLinkBtn.addEventListener('click', function () {
            copyDirectReaderLink('IMP link');
          });
        }

        var copyMcqLinkBtn = document.getElementById('btn-copy-mcq-link');
        if (copyMcqLinkBtn) {
          copyMcqLinkBtn.addEventListener('click', function () {
            copyDirectReaderLink('1 Mark link');
          });
        }

        var previewBtn = document.getElementById('btn-visitor-preview');
        if (previewBtn) {
          previewBtn.addEventListener('click', function () {
            state.visitorPreview = !state.visitorPreview;
            applyEnvironmentClasses();
            renderDashboard();
          });
        }

        var uploadBtn = document.getElementById('btn-open-upload');
        if (uploadBtn) {
          uploadBtn.addEventListener('click', function () {
            openUploadModal();
          });
        }

        var syncRepoBtn = document.getElementById('btn-sync-repo');
        if (syncRepoBtn) {
          syncRepoBtn.addEventListener('click', connectRepoFolder);
        }

        var zipBtn = document.getElementById('btn-download-zip');
        if (zipBtn) {
          zipBtn.addEventListener('click', downloadGitHubZip);
        }

        var backupBtn = document.getElementById('btn-backup-json');
        if (backupBtn) {
          backupBtn.addEventListener('click', downloadBackupJson);
        }

        var restoreBtn = document.getElementById('btn-restore-json');
        var restoreInput = document.getElementById('restore-file-input');
        if (restoreBtn && restoreInput) {
          restoreBtn.addEventListener('click', function () {
            restoreInput.click();
          });
          restoreInput.addEventListener('change', function (e) {
            if (e.target.files && e.target.files[0]) {
              restoreBackupJson(e.target.files[0]);
              restoreInput.value = '';
            }
          });
        }

        var resetSlot = document.getElementById('reset-baked-slot');
        if (resetSlot && !isHostedPublic) {
          resetSlot.appendChild(createTwoStepDeleteControl({
            key: 'reset_to_disk',
            idleLabel: 'Reset Draft',
            confirmLabel: 'Confirm Reset',
            onConfirm: function () {
              idbClearDraft(function () {
                fetchJsonData('./data.json').then(function (localData) {
                  state.data = localData || [];
                  renderDashboard();
                  showToast('Local draft cleared — reloaded data.json.');
                });
              });
            }
          }));
        }

        document.getElementById('upload-subject-select').addEventListener('change', function () {
          syncUploadModalFields();
        });
        document.getElementById('upload-type-select').addEventListener('change', function () {
          syncUploadModalFields();
        });
        document.getElementById('upload-assignment-select').addEventListener('change', function () {
          var val = document.getElementById('upload-assignment-select').value;
          document.getElementById('new-assignment-title-group').classList.toggle('hidden', val !== '__NEW__');
        });
        document.getElementById('upload-mcq-set-select').addEventListener('change', function () {
          var renamePanel = document.getElementById('rename-mcq-set-panel');
          if (renamePanel) renamePanel.classList.add('hidden');
          toggleMcqSetNewFields();
        });
        document.getElementById('btn-rename-mcq-set').addEventListener('click', function () {
          var subj = findSubject(document.getElementById('upload-subject-select').value);
          var setId = document.getElementById('upload-mcq-set-select').value;
          var setObj = findMcqSet(subj, setId);
          if (!setObj) return;
          document.getElementById('rename-mcq-set-name').value = setObj.name || '';
          document.getElementById('rename-mcq-set-note').value = setObj.note || '';
          document.getElementById('rename-mcq-set-panel').classList.remove('hidden');
        });
        document.getElementById('btn-cancel-mcq-set-rename').addEventListener('click', function () {
          document.getElementById('rename-mcq-set-panel').classList.add('hidden');
        });
        document.getElementById('btn-save-mcq-set-rename').addEventListener('click', function () {
          var subj = findSubject(document.getElementById('upload-subject-select').value);
          var setId = document.getElementById('upload-mcq-set-select').value;
          var setObj = findMcqSet(subj, setId);
          if (!setObj) return;
          var newName = document.getElementById('rename-mcq-set-name').value.trim();
          if (!newName) {
            showToast('Please enter a name for the MCQ set.');
            return;
          }
          setObj.name = newName;
          setObj.note = document.getElementById('rename-mcq-set-note').value.trim();
          persistData();
          syncMcqSetSelectFields(setObj.id);
          document.getElementById('rename-mcq-set-panel').classList.add('hidden');
          if (state.activeMcqSubjectId === subj.id) renderMcqModal();
          showToast('MCQ set updated.');
        });
        document.getElementById('upload-form').addEventListener('submit', handleUploadSubmit);
        document.getElementById('btn-copy-ai-prompt').addEventListener('click', copyAiPromptFormat);

        var loadTextBtn = document.getElementById('btn-load-text-file');
        var loadTextInput = document.getElementById('upload-text-file-input');
        if (loadTextBtn && loadTextInput) {
          loadTextBtn.addEventListener('click', function () {
            loadTextInput.click();
          });
          loadTextInput.addEventListener('change', function (e) {
            var f = e.target.files && e.target.files[0];
            if (!f) return;
            var r = new FileReader();
            r.onload = function (ev) {
              document.getElementById('upload-raw-text').value = ev.target.result || '';
              showToast('Loaded "' + f.name + '"! Review fields and click Parse & Add Content.');
              loadTextInput.value = '';
            };
            r.readAsText(f);
          });
        }

        // Clipboard Image Paste Listener for Active Figure Target
        document.addEventListener('paste', function (e) {
          if (isReadOnly() || !state.activeFigureTarget) return;
          var items = e.clipboardData && e.clipboardData.items;
          if (!items) return;
          for (var i = 0; i < items.length; i++) {
            if (items[i].type && items[i].type.indexOf('image/') === 0) {
              e.preventDefault();
              var file = items[i].getAsFile();
              if (!file) return;
              var capEl = document.getElementById('active-figure-caption-input');
              var capText = capEl ? capEl.value : state.activeFigureTarget.prefillCaption;
              var targetSnapshot = state.activeFigureTarget;
              processImageFileToDataUrl(file, function (dataUrl) {
                attachFigureToTarget(targetSnapshot, dataUrl, capText);
              });
              break;
            }
          }
        });

        // Lightbox Close Handlers
        var lightboxEl = document.getElementById('figure-lightbox');
        var closeLbBtn = document.getElementById('btn-close-lightbox');
        if (lightboxEl) {
          lightboxEl.addEventListener('click', function (e) {
            if (e.target === lightboxEl) closeFigureLightbox();
          });
        }
        if (closeLbBtn) {
          closeLbBtn.addEventListener('click', closeFigureLightbox);
        }

        document.getElementById('btn-prev-asgn').addEventListener('click', function () {
          if (!state.activeAsgn) return;
          var subj = findSubject(state.activeAsgn.subjectId);
          if (!subj) return;
          for (var i = 0; i < subj.assignments.length; i++) {
            if (subj.assignments[i].id === state.activeAsgn.assignmentId && i > 0) {
              openAssignmentReader(subj.id, subj.assignments[i - 1].id);
              break;
            }
          }
        });

        document.getElementById('btn-next-asgn').addEventListener('click', function () {
          if (!state.activeAsgn) return;
          var subj = findSubject(state.activeAsgn.subjectId);
          if (!subj) return;
          for (var i = 0; i < subj.assignments.length; i++) {
            if (subj.assignments[i].id === state.activeAsgn.assignmentId && i < subj.assignments.length - 1) {
              openAssignmentReader(subj.id, subj.assignments[i + 1].id);
              break;
            }
          }
        });

        document.getElementById('btn-toggle-asgn-mcq-key').addEventListener('click', function () {
          state.asgnMcqRevealAll = !state.asgnMcqRevealAll;
          renderAssignmentModal();
        });

        document.getElementById('btn-toggle-imp-mcq-key').addEventListener('click', function () {
          state.impMcqRevealAll = !state.impMcqRevealAll;
          renderImpModal();
        });

        document.getElementById('btn-toggle-selftest').addEventListener('click', function () {
          state.impSelfTest = !state.impSelfTest;
          state.impRevealed = {};
          renderImpModal();
        });

        document.getElementById('btn-toggle-mcq-mode').addEventListener('click', function () {
          state.mcqAnswerKeyMode = !state.mcqAnswerKeyMode;
          renderMcqModal();
        });

        document.getElementById('btn-reset-mcq-quiz').addEventListener('click', function () {
          var subj = findSubject(state.activeMcqSubjectId);
          if (subj) {
            var sets = getSubjectMcqSets(subj);
            for (var s = 0; s < sets.length; s++) {
              var sMcqs = sets[s].mcqs || [];
              for (var i = 0; i < sMcqs.length; i++) {
                delete state.mcqSelections[sMcqs[i].id];
              }
            }
          }
          renderMcqModal();
          showToast('Quiz answers reset.');
        });

        // Delegated modal close & code copy
        document.addEventListener('click', function (e) {
          var closeBtn = e.target.closest('[data-close-modal]');
          if (closeBtn) {
            closeModal(closeBtn.getAttribute('data-close-modal'));
            return;
          }

          if (e.target.classList.contains('modal-backdrop')) {
            closeModal(e.target.id);
            return;
          }

          var copyBtn = e.target.closest('.code-copy-btn');
          if (copyBtn) {
            var wrap = copyBtn.closest('.code-block-wrap');
            var codeEl = wrap ? wrap.querySelector('code') : null;
            if (codeEl && navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(codeEl.textContent).then(function () {
                var orig = copyBtn.textContent;
                copyBtn.textContent = 'Copied!';
                setTimeout(function () { copyBtn.textContent = orig; }, 1500);
              });
            }
          }
        });

        document.addEventListener('keydown', function (e) {
          var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
          var isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';
          if (!isTyping && state.activeAsgn && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            var targetBtnId = e.key === 'ArrowLeft' ? 'btn-prev-asgn' : 'btn-next-asgn';
            var navBtn = document.getElementById(targetBtnId);
            if (navBtn && !navBtn.disabled) {
              e.preventDefault();
              navBtn.click();
              return;
            }
          }
          if (e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'GoBack' || e.keyCode === 461 || e.keyCode === 10009) {
            var lb = document.getElementById('figure-lightbox');
            if (lb && lb.classList.contains('open')) {
              e.preventDefault();
              closeFigureLightbox();
              return;
            }
            var openModals = document.querySelectorAll('.modal-backdrop.open');
            if (openModals.length > 0) {
              e.preventDefault();
              closeModal(openModals[openModals.length - 1].id);
            }
          }
        });

        window.addEventListener('popstate', function () {
          var lb = document.getElementById('figure-lightbox');
          if (lb && lb.classList.contains('open')) {
            closeFigureLightbox();
            return;
          }
          var openModals = document.querySelectorAll('.modal-backdrop.open');
          if (openModals.length > 0) {
            closeModal(openModals[openModals.length - 1].id, true);
          }
        });

      }

      /* ----------------------------------------------------------------------
         16. BOOTSTRAP APPLICATION
         ---------------------------------------------------------------------- */
      applyEnvironmentClasses();
      updateThemeUI();
      loadReaderScale();
      loadReaderDensity();
      loadReaderControlsCollapsed();
      loadInitialData();
      bindEvents();
      renderDashboard();
      handleInitialUrlRoute();
    })();
