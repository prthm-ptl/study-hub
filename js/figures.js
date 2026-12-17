/* Inline figure attachments, clipboard paste, repo folder sync & zoom lightbox */
import { state, hooks } from './state.js';
import { isReadOnly } from './env-detect.js';
import { findTargetItem, persistData } from './data-store.js';
import { showToast, createTwoStepDeleteControl } from './ui-helpers.js';
import { escapeHtml } from './markdown-parser.js';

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
  if (kind === 'qa') hooks.renderAssignmentModal();
  else if (kind === 'imp') hooks.renderImpModal();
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
    if (target.kind === 'qa') hooks.renderAssignmentModal();
    else if (target.kind === 'imp') hooks.renderImpModal();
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
  if (kind === 'qa') hooks.renderAssignmentModal();
  else if (kind === 'imp') hooks.renderImpModal();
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
      (function (fig, figIdx) {
        var figCard = document.createElement('div');
        figCard.className = 'qa-figure-card';

        var qSnippet = item.question ? String(item.question).trim() : '';
        var fallbackAlt = qSnippet
          ? ('Diagram for: ' + qSnippet.slice(0, 80) + (qSnippet.length > 80 ? '...' : ''))
          : ('Figure ' + (figIdx + 1) + ' attached to this question');
        var altText = (fig.caption && String(fig.caption).trim()) ? String(fig.caption).trim() : fallbackAlt;

        var imgEl = document.createElement('img');
        imgEl.className = 'qa-figure-img';
        imgEl.src = fig.dataUrl;
        imgEl.alt = altText;
        imgEl.setAttribute('tabindex', '0');
        imgEl.setAttribute('role', 'button');
        imgEl.setAttribute('aria-label', altText + ' — press Enter to zoom');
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
      })(item.figures[f], f);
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
          if (kind === 'qa') hooks.renderAssignmentModal();
          else if (kind === 'imp') hooks.renderImpModal();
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
      if (kind === 'qa') hooks.renderAssignmentModal();
      else if (kind === 'imp') hooks.renderImpModal();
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

export {
  toggleInlineFigureUploader,
  updateRepoSyncButtonUI,
  connectRepoFolder,
  saveImageFileToConnectedRepo,
  dataUrlToBlob,
  processImageFileToDataUrl,
  attachFigureToTarget,
  deleteFigureFromItem,
  openFigureLightbox,
  closeFigureLightbox,
  appendFiguresAndAlerts
};
