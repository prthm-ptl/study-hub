/* Full-page readers: Assignment Q&A, IMP Exam Focus & 1 Mark MCQ Practice */
import { state, hooks } from './state.js';
import { isReadOnly } from './env-detect.js';
import {
  findSubject,
  findAssignment,
  getSubjectMcqSets,
  findMcqSet,
  getSubjectMcqCount
} from './data-store.js';
import {
  openModal,
  closeModal,
  syncUrlParams,
  createTwoStepDeleteControl
} from './ui-helpers.js';
import {
  escapeHtml,
  formatInlineMarkdown,
  formatRichText,
  renderMermaidDiagrams
} from './markdown-parser.js';
import { toggleInlineFigureUploader, appendFiguresAndAlerts } from './figures.js';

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
      toggleAsgnMcqBtn.setAttribute('aria-pressed', String(state.asgnMcqRevealAll));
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
        hooks.deleteAssignment(subj.id, asgn.id);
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
          hooks.deleteQaItem(subj.id, asgn.id, item.id);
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
  selfTestBtn.setAttribute('aria-pressed', String(state.impSelfTest));
  selfTestBtn.className = state.impSelfTest ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';

  var impMcqCount = subj.imps.filter(function (it) { return it.type === 'mcq'; }).length;
  var toggleImpMcqBtn = document.getElementById('btn-toggle-imp-mcq-key');
  if (toggleImpMcqBtn) {
    if (impMcqCount > 0) {
      toggleImpMcqBtn.classList.remove('hidden');
      toggleImpMcqBtn.textContent = state.impMcqRevealAll
        ? 'MCQ Answers: Shown'
        : 'MCQ Answers: Interactive';
      toggleImpMcqBtn.setAttribute('aria-pressed', String(state.impMcqRevealAll));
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
          hooks.deleteImpItem(subj.id, imp.id);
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
  modeBtn.setAttribute('aria-pressed', String(state.mcqAnswerKeyMode));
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
            hooks.deleteMcqItem(subj.id, itemId);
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

export {
  openAssignmentReader,
  renderAssignmentModal,
  openImpReader,
  renderImpModal,
  isPriorityExamChapter,
  getSortedMcqList,
  openMcqReader,
  renderMcqModal,
  buildInlineMcqBody
};
