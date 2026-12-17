/* Zero-dependency ZIP builder, data.json export & backup restore */
import { state, hooks } from './state.js';
import { isReadOnly } from './env-detect.js';
import { normalizeDataset, persistData } from './data-store.js';
import { showToast } from './ui-helpers.js';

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
      hooks.renderDashboard();
      showToast('Backup restored (' + state.data.length + ' subjects).');
    } catch (err) {
      showToast('Could not restore JSON: ' + err.message);
    }
  };
  reader.readAsText(file);
}

export {
  crc32Bytes,
  dataUrlToUint8Array,
  buildZipBlob,
  downloadGitHubZip,
  downloadBackupJson,
  restoreBackupJson
};
