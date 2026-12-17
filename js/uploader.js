/* Bulk AI content uploader modal, content mutations & AI prompt template */
import { state, hooks } from './state.js';
import { isReadOnly } from './env-detect.js';
import {
  findSubject,
  findAssignment,
  getSubjectMcqSets,
  findMcqSet,
  persistData
} from './data-store.js';
import { openModal, closeModal, showToast } from './ui-helpers.js';
import { parseQaBlocks, parseMcqBlocks } from './markdown-parser.js';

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
    hooks.renderDashboard();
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
    hooks.renderDashboard();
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
    hooks.renderDashboard();
    showToast('Added ' + parsedMcqs.length + ' MCQ(s) to ' + targetSubj.name + ' → ' + targetSet.name + '.');
  }
}

function deleteSubject(subjectId) {
  if (isReadOnly()) return;
  state.data = state.data.filter(function (s) { return s.id !== subjectId; });
  persistData();
  hooks.renderDashboard();
  showToast('Subject deleted.');
}

function deleteAssignment(subjectId, assignmentId) {
  if (isReadOnly()) return;
  var subj = findSubject(subjectId);
  if (!subj) return;
  subj.assignments = subj.assignments.filter(function (a) { return a.id !== assignmentId; });
  persistData();
  hooks.renderDashboard();
  showToast('Assignment deleted.');
}

function deleteQaItem(subjectId, assignmentId, itemId) {
  if (isReadOnly()) return;
  var subj = findSubject(subjectId);
  var asgn = findAssignment(subj, assignmentId);
  if (!asgn) return;
  asgn.items = asgn.items.filter(function (q) { return q.id !== itemId; });
  persistData();
  hooks.renderDashboard();
  hooks.renderAssignmentModal();
  showToast('Question deleted.');
}

function deleteImpItem(subjectId, impId) {
  if (isReadOnly()) return;
  var subj = findSubject(subjectId);
  if (!subj) return;
  subj.imps = subj.imps.filter(function (imp) { return imp.id !== impId; });
  persistData();
  hooks.renderDashboard();
  hooks.renderImpModal();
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
  hooks.renderDashboard();
  hooks.renderMcqModal();
  showToast('MCQ deleted.');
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

export {
  openUploadModal,
  syncUploadModalFields,
  syncMcqSetSelectFields,
  toggleMcqSetNewFields,
  handleUploadSubmit,
  deleteSubject,
  deleteAssignment,
  deleteQaItem,
  deleteImpItem,
  deleteMcqItem,
  copyAiPromptFormat
};
