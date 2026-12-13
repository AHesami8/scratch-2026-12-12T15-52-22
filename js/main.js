/* Main: bootstrap, screen routing, level list rendering */
(function (global) {
  'use strict';

  function renderLevels() {
    var list = document.getElementById('levelsList');
    var empty = document.getElementById('levelsEmpty');
    var levels = Storage.getLevels();
    list.innerHTML = '';
    if (!levels.length) {
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';
    levels.slice().reverse().forEach(function (lv) {
      var best = Storage.getBestScore(lv.id);
      var card = document.createElement('div');
      card.className = 'level-card';

      var info = document.createElement('div');
      info.className = 'lc-info';
      var nm = document.createElement('div');
      nm.className = 'lc-name';
      nm.textContent = lv.name || 'بی‌نام';
      var meta = document.createElement('div');
      meta.className = 'lc-meta';
      meta.textContent = (lv.notes ? lv.notes.length : 0) + ' نوت · ' + (lv.columns || 4) + ' ستون · BPM ' + (lv.bpm || 120) + (best ? ' · رکورد ' + best.score : '');
      info.appendChild(nm);
      info.appendChild(meta);

      var exp = document.createElement('button');
      exp.className = 'lc-del';
      exp.style.color = 'var(--neon2)';
      exp.textContent = '⬇';
      exp.title = 'Export';
      exp.addEventListener('click', function (e) {
        e.stopPropagation();
        Storage.downloadLevelBundle(lv).then(function () { UI.toast('فایل مرحله دانلود شد'); });
      });

      var play = document.createElement('span');
      play.className = 'lc-play';
      play.textContent = '▶';

      var del = document.createElement('button');
      del.className = 'lc-del';
      del.textContent = '✕';
      del.title = 'حذف';
      del.addEventListener('click', function (e) {
        e.stopPropagation();
        if (confirm('مرحله «' + lv.name + '» حذف شود؟')) {
          Storage.deleteLevel(lv.id);
          renderLevels();
          UI.toast('حذف شد');
        }
      });

      card.addEventListener('click', function () {
        Game.audio.stop();
        Game.audio.buffer = null;
        UI.showScreen('game');
        setTimeout(function () { Game.start(lv); }, 30);
      });

      card.appendChild(info);
      card.appendChild(exp);
      card.appendChild(play);
      card.appendChild(del);
      list.appendChild(card);
    });
  }

  function publishAllLevels() {
    var levels = Storage.getLevels();
    if (!levels.length) { UI.toast('مرحله‌ای برای انتشار نیست'); return; }
    UI.toast('در حال آماده‌سازی بسته انتشار...');
    Promise.all(levels.map(function (lv) {
      return Storage.exportLevelBundle(lv).then(function (json) {
        return JSON.parse(json);
      }).catch(function () { return null; });
    })).then(function (bundles) {
      var cleaned = bundles.filter(Boolean);
      var js = 'window.__BUILTIN_LEVELS = ' + JSON.stringify(cleaned) + ';\n';
      var blob = new Blob([js], { type: 'application/javascript' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'builtin.js';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      UI.toast('فایل builtin.js دانلود شد — آن را در js/ بگذار و در index.html اضافه کن');
    });
  }

  function loadBuiltinLevels() {
    if (!global.__BUILTIN_LEVELS || !Array.isArray(global.__BUILTIN_LEVELS)) return Promise.resolve();
    var existing = Storage.getLevels();
    var existingNames = {};
    existing.forEach(function (l) { existingNames[l.name] = true; });
    var tasks = global.__BUILTIN_LEVELS.map(function (bundle) {
      if (!bundle || !bundle.meta) return Promise.resolve();
      if (existingNames[bundle.meta.name]) return Promise.resolve();
      var meta = {};
      for (var k in bundle.meta) meta[k] = bundle.meta[k];
      meta.id = undefined; // new id
      var audioBlob = null;
      if (bundle.audioBase64) {
        try {
          var bin = atob(bundle.audioBase64);
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          audioBlob = new Blob([bytes], { type: bundle.audioMime || 'audio/mpeg' });
        } catch (e) { audioBlob = null; }
      }
      return Storage.saveLevelWithAudio(meta, audioBlob).catch(function (err) { console.error('builtin import', err); });
    });
    return Promise.all(tasks);
  }

  function wireMenu() {
    document.querySelectorAll('[data-goto]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-goto');
        if (target === 'levels') renderLevels();
        if (target === 'engine') {
          // Always start with a fresh editor when coming from the menu
          Engine.reset();
        }
        UI.showScreen(target);
      });
    });
    document.getElementById('btnHelp').addEventListener('click', UI.openHelp);
    document.getElementById('btnCloseHelp').addEventListener('click', UI.closeHelp);
    var btnSettings = document.getElementById('btnSettings');
    var settingsModal = document.getElementById('settingsModal');
    var perfToggle = document.getElementById('perfToggle');
    if (btnSettings) btnSettings.addEventListener('click', function () {
      if (perfToggle) perfToggle.checked = UI.Perf.enabled();
      if (settingsModal) settingsModal.classList.add('open');
    });
    var btnCloseSettings = document.getElementById('btnCloseSettings');
    if (btnCloseSettings) btnCloseSettings.addEventListener('click', function () {
      if (settingsModal) settingsModal.classList.remove('open');
      UI.toast('تنظیمات ذخیره شد');
    });
    if (settingsModal) settingsModal.addEventListener('click', function (e) {
      if (e.target === settingsModal) settingsModal.classList.remove('open');
    });
    if (perfToggle) perfToggle.addEventListener('change', function (e) {
      UI.Perf.set(e.target.checked);
      if (global.Game && Game._resize) Game._resize();
      if (global.Engine && Engine._resize) Engine._resize();
    });
    document.getElementById('helpModal').addEventListener('click', function (e) {
      if (e.target.id === 'helpModal') UI.closeHelp();
    });

    // publish all levels
    var publishBtn = document.getElementById('btnPublishLevels');
    if (publishBtn) publishBtn.addEventListener('click', publishAllLevels);

    // import level
    var importInput = document.getElementById('importLevelInput');
    document.getElementById('btnImportLevel').addEventListener('click', function () { importInput.click(); });
    importInput.addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      Storage.importLevelBundleFromFile(f).then(function (lv) {
        renderLevels();
        UI.toast('مرحله وارد شد ✓');
      }).catch(function (err) { console.error(err); UI.toast('فایل معتبر نیست: ' + (err.message || '')); });
      e.target.value = '';
    });
  }

  function bootstrap() {
    UI.Perf.init();
    try { wireMenu(); } catch (e) { console.error('wireMenu failed', e); }
    try { Engine.init(); } catch (e) { console.error('Engine.init failed', e); }
    try { Game.init(); } catch (e) { console.error('Game.init failed', e); }
    try {
      loadBuiltinLevels().then(function () { renderLevels(); }).catch(function () { renderLevels(); });
    } catch (e) { console.error('builtin load failed', e); renderLevels(); }

    // menu pulse using audio clock or system time
    UI.startMenuPulse(null, 110);

    global.onScreenChange = function (name) {
      if (name === 'menu') {
        UI.startMenuPulse(null, 110);
      } else {
        UI.stopMenuPulse();
      }
      if (name === 'levels') renderLevels();
    };

    // register service worker for PWA
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        // check for updates on load
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function (err) {
        console.warn('SW register failed', err);
      });

      // Reload page once when a new SW takes over (so stale JS/CSS is replaced)
      var reloaded = false;
      navigator.serviceWorker.addEventListener('message', function (e) {
        if (e.data && e.data.type === 'SW_UPDATED' && !reloaded) {
          reloaded = true;
          try { window.location.reload(); } catch (err) {}
        }
      });

      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!reloaded) { reloaded = true; try { window.location.reload(); } catch (err) {} }
      });
    }

    // expose for debugging
    window.__rf = { Storage: Storage, Engine: Engine, Game: Game, UI: UI };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
