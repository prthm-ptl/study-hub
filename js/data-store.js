/* Data normalization, loading, persistence & lookup helpers */
import { state, hooks } from './state.js';
import { idbGetDraft, idbSetDraft } from './storage.js';
import { isHostedPublic } from './env-detect.js';
import { parseAcceptedAnswersList } from './markdown-parser.js';
import { showToast } from './ui-helpers.js';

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
  hooks.renderDashboard();
  if (state.activeAsgn) hooks.renderAssignmentModal();
  if (state.activeImpSubjectId) hooks.renderImpModal();
  if (state.activeMcqSubjectId) hooks.renderMcqModal();
  hooks.handleInitialUrlRoute();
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

export {
  normalizeFigures,
  normalizeDataset,
  fetchJsonData,
  refreshAllViews,
  loadInitialData,
  loadSampleDemo,
  persistData,
  findSubject,
  findAssignment,
  matchesQuery,
  getFilteredSubjects,
  getSubjectMcqSets,
  findMcqSet,
  getSubjectMcqCount,
  findTargetItem
};
