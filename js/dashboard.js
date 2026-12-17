/* Dashboard stats, quick-jump nav, subject cards & assignment cards */
import { state, hooks } from './state.js';
import { isReadOnly } from './env-detect.js';
import {
  getFilteredSubjects,
  getSubjectMcqSets,
  getSubjectMcqCount,
  loadSampleDemo
} from './data-store.js';
import { escapeHtml } from './markdown-parser.js';
import { createTwoStepDeleteControl } from './ui-helpers.js';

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
      hooks.openUploadModal(subj.id, 'assignment');
    });
    topActions.appendChild(quickUploadBtn);

    var delSubjCtrl = createTwoStepDeleteControl({
      key: 'del_subj_' + subj.id,
      idleLabel: 'Delete Subject',
      confirmLabel: 'Confirm Delete',
      title: 'Delete entire subject',
      onConfirm: function () {
        hooks.deleteSubject(subj.id);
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
    hooks.openImpReader(subj.id);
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
          hooks.openMcqReader(subj.id, setObj.id);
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
      hooks.openMcqReader(subj.id, 'ALL');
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
      hooks.openMcqReader(subj.id, 'ALL');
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
        hooks.deleteAssignment(subj.id, asgn.id);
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
      hooks.openUploadModal(subj.id, 'assignment', asgn.id);
    } else {
      hooks.openAssignmentReader(subj.id, asgn.id);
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

export { renderDashboard, buildSubjectCard, buildAssignmentCard };
