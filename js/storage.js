/* Sandbox-safe storage wrapper (localStorage + in-memory fallback) & IndexedDB drafts */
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

export { safeStorage, STORAGE_KEYS, idbGetDraft, idbSetDraft, idbClearDraft };
