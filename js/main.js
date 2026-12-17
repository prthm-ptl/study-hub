/* Application entry point: wires cross-module hooks, binds events & bootstraps */
import { state, hooks } from './state.js';
import { idbClearDraft } from './storage.js';
import { isHostedPublic, isReadOnly, applyEnvironmentClasses } from './env-detect.js';
import {
  updateThemeUI,
  toggleTheme,
  loadReaderScale,
  setReaderScale,
  loadReaderControlsCollapsed,
  toggleReaderControlsCollapsed,
  loadReaderDensity,
  cycleReaderDensity,
  showToast,
  createTwoStepDeleteControl,
  closeModal,
  copyDirectReaderLink
} from './ui-helpers.js';
import {
  fetchJsonData,
  refreshAllViews,
  loadInitialData,
  persistData,
  findSubject,
  getSubjectMcqSets,
  findMcqSet
} from './data-store.js';
import {
  connectRepoFolder,
  processImageFileToDataUrl,
  attachFigureToTarget,
  closeFigureLightbox
} from './figures.js';
import {
  openAssignmentReader,
  renderAssignmentModal,
  openImpReader,
  renderImpModal,
  openMcqReader,
  renderMcqModal
} from './readers.js';
import { renderDashboard } from './dashboard.js';
import {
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
} from './uploader.js';
import {
  downloadGitHubZip,
  downloadBackupJson,
  restoreBackupJson
} from './exporter.js';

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

/* Wire shared cross-module hooks once before bootstrapping */
hooks.refreshAllViews = refreshAllViews;
hooks.renderDashboard = renderDashboard;
hooks.renderAssignmentModal = renderAssignmentModal;
hooks.renderImpModal = renderImpModal;
hooks.renderMcqModal = renderMcqModal;
hooks.openAssignmentReader = openAssignmentReader;
hooks.openImpReader = openImpReader;
hooks.openMcqReader = openMcqReader;
hooks.openUploadModal = openUploadModal;
hooks.deleteSubject = deleteSubject;
hooks.deleteAssignment = deleteAssignment;
hooks.deleteQaItem = deleteQaItem;
hooks.deleteImpItem = deleteImpItem;
hooks.deleteMcqItem = deleteMcqItem;
hooks.handleInitialUrlRoute = handleInitialUrlRoute;

/* ----------------------------------------------------------------------
   BOOTSTRAP APPLICATION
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

