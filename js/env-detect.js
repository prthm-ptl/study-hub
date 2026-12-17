/* Environment detection (local creator mode vs. public hosted mode) */
import { state } from './state.js';

var isHostedPublic =
  (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1' &&
  window.location.hostname !== '' &&
  window.self === window.top;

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

export { isHostedPublic, isReadOnly, applyEnvironmentClasses };
