/* Theme, reader scale/density, toast notifications, two-step confirms, modals & URL sync */
import { state } from './state.js';
import { safeStorage, STORAGE_KEYS } from './storage.js';

function updateThemeUI() {
  var current = document.documentElement.getAttribute('data-theme') || 'light';
  var isDark = current === 'dark';
  var nextLabel = isDark ? 'Switch to light theme' : 'Switch to dark theme';
  var themeToggleBtn = document.getElementById('btn-theme-toggle');
  if (themeToggleBtn) {
    themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    themeToggleBtn.setAttribute('aria-label', nextLabel);
  }
  var themeSyncBtns = document.querySelectorAll('[data-theme-sync]');
  for (var t = 0; t < themeSyncBtns.length; t++) {
    themeSyncBtns[t].setAttribute('aria-pressed', String(isDark));
    themeSyncBtns[t].setAttribute('aria-label', nextLabel);
  }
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
    var isActive = Math.abs(btnScale - numeric) < 0.01;
    scaleBtns[i].classList.toggle('active', isActive);
    scaleBtns[i].setAttribute('aria-pressed', String(isActive));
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
    toggleBtns[j].setAttribute('aria-label', state.readerControlsCollapsed ? 'Show reader controls' : 'Hide reader controls');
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
    btns[j].setAttribute('aria-label', label + '. Activate to cycle card density.');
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

export {
  updateThemeUI,
  toggleTheme,
  loadReaderScale,
  setReaderScale,
  applyReaderControlsCollapsed,
  loadReaderControlsCollapsed,
  toggleReaderControlsCollapsed,
  applyReaderDensity,
  loadReaderDensity,
  cycleReaderDensity,
  showToast,
  createTwoStepDeleteControl,
  openModal,
  closeModal,
  syncUrlParams,
  clearUrlRouteParams,
  copyDirectReaderLink
};
