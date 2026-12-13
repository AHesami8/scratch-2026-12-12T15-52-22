/* Storage: metadata in localStorage, audio blobs in IndexedDB (no 5MB limit) */
(function (global) {
  'use strict';

  var LEVELS_KEY = 'rhythmforge.levels.v2';
  var SCORES_KEY = 'rhythmforge.scores.v1';
  var DB_NAME = 'rhythmforge_db';
  var DB_VERSION = 1;
  var STORE_AUDIO = 'audio';

  var _dbPromise = null;

  function openDB() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) { reject(new Error('IndexedDB not supported')); return; }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_AUDIO)) {
          db.createObjectStore(STORE_AUDIO);
        }
      };
      req.onsuccess = function (e) { resolve(e.target.result); };
      req.onerror = function (e) { reject(e.target.error || new Error('IndexedDB error')); };
    });
    return _dbPromise;
  }

  function idbPut(key, value) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_AUDIO, 'readwrite');
        var st = tx.objectStore(STORE_AUDIO);
        var r = st.put(value, key);
        r.onsuccess = function () { resolve(true); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }

  function idbGet(key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_AUDIO, 'readonly');
        var st = tx.objectStore(STORE_AUDIO);
        var r = st.get(key);
        r.onsuccess = function () { resolve(r.result || null); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }

  function idbDel(key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_AUDIO, 'readwrite');
        var st = tx.objectStore(STORE_AUDIO);
        var r = st.delete(key);
        r.onsuccess = function () { resolve(true); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }

  function safeParse(str, fallback) {
    try { return JSON.parse(str); } catch (e) { return fallback; }
  }

  function uid() {
    return 'lv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  var _migrated = false;
  function migrateV1() {
    if (_migrated) return;
    _migrated = true;
    var old = safeParse(localStorage.getItem('rhythmforge.levels.v1'), []);
    if (!Array.isArray(old) || !old.length) return;
    // Only migrate if v2 empty
    var cur = safeParse(localStorage.getItem(LEVELS_KEY), []);
    if (Array.isArray(cur) && cur.length) return;
    var migrated = [];
    old.forEach(function (lv) {
      var blob = null;
      if (lv.audioDataUrl) {
        try {
          var idx = lv.audioDataUrl.indexOf(',');
          var b64 = idx >= 0 ? lv.audioDataUrl.substring(idx + 1) : lv.audioDataUrl;
          var bin = atob(b64);
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          blob = new Blob([bytes], { type: 'audio/mpeg' });
        } catch (e) { blob = null; }
      }
      if (blob) idbPut(lv.id, blob).catch(function(){});
      var slim = {};
      for (var k in lv) if (k !== 'audioDataUrl' && k !== 'audioBlob') slim[k] = lv[k];
      slim.hasAudio = !!blob;
      migrated.push(slim);
    });
    localStorage.setItem(LEVELS_KEY, JSON.stringify(migrated));
  }

  function getLevels() {
    migrateV1();
    var raw = localStorage.getItem(LEVELS_KEY);
    var arr = safeParse(raw, []);
    if (!Array.isArray(arr)) arr = [];
    return arr;
  }

  function saveLevels(levels) {
    // strip audioDataUrl to avoid localStorage quota
    var slim = levels.map(function (l) {
      var c = {};
      for (var k in l) if (k !== 'audioDataUrl' && k !== 'audioBlob') c[k] = l[k];
      return c;
    });
    localStorage.setItem(LEVELS_KEY, JSON.stringify(slim));
  }

  function addLevel(level) {
    var levels = getLevels();
    if (!level.id) level.id = uid();
    level.createdAt = level.createdAt || Date.now();
    var idx = -1;
    for (var i = 0; i < levels.length; i++) if (levels[i].id === level.id) { idx = i; break; }
    // merge audioDataUrl presence flag
    var slim = {};
    for (var k in level) if (k !== 'audioDataUrl' && k !== 'audioBlob') slim[k] = level[k];
    slim.hasAudio = !!level.audioBlob;
    if (idx >= 0) levels[idx] = slim; else levels.push(slim);
    saveLevels(levels);
    return level;
  }

  function saveLevelWithAudio(level, audioBlob) {
    if (!level.id) level.id = uid();
    // save blob to IndexedDB
    var p = audioBlob ? idbPut(level.id, audioBlob) : Promise.resolve(true);
    return p.then(function () {
      level.audioBlob = audioBlob || null;
      addLevel(level);
      return level;
    });
  }

  function getLevel(id) {
    var levels = getLevels();
    for (var i = 0; i < levels.length; i++) if (levels[i].id === id) return levels[i];
    return null;
  }

  function getLevelAudio(id) {
    return idbGet(id);
  }

  function deleteLevel(id) {
    var levels = getLevels().filter(function (l) { return l.id !== id; });
    saveLevels(levels);
    return idbDel(id).catch(function () {});
  }

  function getScores() {
    var raw = localStorage.getItem(SCORES_KEY);
    var obj = safeParse(raw, {});
    return (obj && typeof obj === 'object') ? obj : {};
  }

  function getBestScore(id) {
    var s = getScores();
    return s[id] || null;
  }

  function setBestScore(id, data) {
    var s = getScores();
    var prev = s[id];
    if (!prev || data.score > prev.score) {
      s[id] = data;
      localStorage.setItem(SCORES_KEY, JSON.stringify(s));
      return true;
    }
    return false;
  }

  // Export: returns { meta, audioBase64 } as a big JSON string
  function exportLevelBundle(level) {
    return getLevelAudio(level.id).then(function (blob) {
      var meta = {};
      for (var k in level) if (k !== 'audioBlob' && k !== 'audioDataUrl') meta[k] = level[k];
      if (!blob) return JSON.stringify({ meta: meta, audioBase64: null }, null, 2);
      return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () {
          var dataUrl = r.result;
          var base64 = dataUrl.substring(dataUrl.indexOf(',') + 1);
          resolve(JSON.stringify({ meta: meta, audioBase64: base64, audioMime: blob.type || 'audio/mpeg' }, null, 2));
        };
        r.onerror = function () { reject(r.error); };
        r.readAsDataURL(blob);
      });
    });
  }

  function downloadLevelBundle(level) {
    return exportLevelBundle(level).then(function (json) {
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = (level.name || 'level').replace(/[^\w\-]+/g, '_') + '.rflevel.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    });
  }

  function importLevelBundleFromFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var obj = safeParse(reader.result, null);
        if (!obj) return reject(new Error('JSON نامعتبر'));
        var meta = obj.meta || obj;
        if (!meta.notes) return reject(new Error('نوت‌ها موجود نیست'));
        var audioBlob = null;
        if (obj.audioBase64) {
          try {
            var bin = atob(obj.audioBase64);
            var len = bin.length;
            var bytes = new Uint8Array(len);
            for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
            audioBlob = new Blob([bytes], { type: obj.audioMime || 'audio/mpeg' });
          } catch (e) { /* ignore */ }
        }
        delete meta.audioDataUrl;
        delete meta.audioBlob;
        meta.id = undefined; // new id on import
        saveLevelWithAudio(meta, audioBlob).then(resolve).catch(reject);
      };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsText(file);
    });
  }

  global.Storage = {
    uid: uid,
    getLevels: getLevels,
    saveLevels: saveLevels,
    addLevel: addLevel,
    saveLevelWithAudio: saveLevelWithAudio,
    getLevel: getLevel,
    getLevelAudio: getLevelAudio,
    deleteLevel: deleteLevel,
    getBestScore: getBestScore,
    setBestScore: setBestScore,
    exportLevelBundle: exportLevelBundle,
    downloadLevelBundle: downloadLevelBundle,
    importLevelBundleFromFile: importLevelBundleFromFile
  };
})(window);
