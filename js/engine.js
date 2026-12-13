/* Engine (Editor): record notes while music plays */
(function (global) {
  'use strict';

  var DEFAULT_KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y'];
  var NOTE_DISPLAY_WINDOW = 4; // seconds visible

  var Engine = {
    audio: null,
    canvas: null,
    ctx: null,
    notes: [],
    columns: 4,
    bpm: 120,
    levelName: '',
    editingId: null,
    audioFileName: '',
    audioBlob: null,
    theme: '#22d3ee',
    _raf: null,
    _dpr: 1,
    _listening: false,

    init: function () {
      var self = this;
      this.canvas = document.getElementById('engineCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new global.AudioEngine();
      this.audio.onEnded = function () { self._updatePlayBtn(); };

      this._resize();
      window.addEventListener('resize', function () { self._resize(); });

      // column change
      document.getElementById('columnCount').addEventListener('change', function (e) {
        self.columns = parseInt(e.target.value, 10) || 4;
        self._buildKeyRow();
        self._renderKeyHint();
      });
      document.getElementById('bpmInput').addEventListener('change', function (e) {
        self.bpm = parseInt(e.target.value, 10) || 120;
      });
      document.getElementById('themeColor').addEventListener('input', function (e) {
        self.theme = e.target.value || '#22d3ee';
      });

      // file input
      document.getElementById('musicFile').addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        self.audioFileName = file.name;
        UI.toast('در حال بارگذاری موسیقی...');
        self.audioBlob = file;
        self.audio.loadFile(file).then(function () {
          UI.toast('موسیقی بارگذاری شد ✓');
          document.getElementById('engineHint').style.display = 'none';
        }).catch(function (err) {
          console.error(err);
          UI.toast('خطا در بارگذاری فایل صوتی');
        });
      });

      // buttons
      document.getElementById('btnPlayPause').addEventListener('click', function () { self.togglePlay(); });
      document.getElementById('btnRestart').addEventListener('click', function () { self.restart(); });
      var newBtn = document.getElementById('btnNewLevel');
      if (newBtn) newBtn.addEventListener('click', function () {
        if (Engine.notes.length && !confirm('نوت‌های ذخیره‌نشده پاک شوند و مرحله جدید شروع شود؟')) return;
        Engine.reset();
        UI.toast('مرحله جدید آماده است');
      });
      document.getElementById('btnUndo').addEventListener('click', function () { self.undoLast(); });
      document.getElementById('btnClearNotes').addEventListener('click', function () { self.clearNotes(); });
      document.getElementById('btnSaveLevel').addEventListener('click', function () { self.saveLevel(); });

      // keyboard
      window.addEventListener('keydown', this._onKeyDown.bind(this));

      this._buildKeyRow();
      this._renderKeyHint();
      this._loop();
    },

    reset: function () {
      this.notes = [];
      this.columns = 4;
      this.bpm = 120;
      this.levelName = '';
      this.editingId = null;
      this.audioFileName = '';
      this.audioBlob = null;
      this.theme = '#22d3ee';
      this.audio.stop();
      document.getElementById('levelName').value = '';
      document.getElementById('columnCount').value = '4';
      document.getElementById('bpmInput').value = '120';
      document.getElementById('themeColor').value = '#22d3ee';
      document.getElementById('musicFile').value = '';
      document.getElementById('engineHint').style.display = 'grid';
      this._buildKeyRow();
      this._renderKeyHint();
      this._updateCount();
      this._updatePlayBtn();
    },

    loadLevelForEdit: function (level) {
      this.reset();
      this.editingId = level.id || null;
      this.levelName = level.name || '';
      this.columns = level.columns || 4;
      this.bpm = level.bpm || 120;
      this.notes = (level.notes || []).slice();
      this.theme = level.theme || '#22d3ee';
      document.getElementById('levelName').value = this.levelName;
      document.getElementById('columnCount').value = String(this.columns);
      document.getElementById('bpmInput').value = String(this.bpm);
      document.getElementById('themeColor').value = this.theme;
      this._buildKeyRow();
      this._renderKeyHint();
      this._updateCount();
      this.audioFileName = level.audioFileName || '';
      if (level.hasAudio || level.audioBlob) UI.toast('برای ویرایش، فایل صوتی را دوباره انتخاب کن');
    },

    _resize: function () {
      if (!this.canvas) return;
      var rect = this.canvas.getBoundingClientRect();
      this._dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.floor(rect.width * this._dpr));
      this.canvas.height = Math.max(1, Math.floor(rect.height * this._dpr));
    },

    _buildKeyRow: function () {
      var row = document.getElementById('keyRow');
      if (!row) return;
      row.innerHTML = '';
      for (var i = 0; i < this.columns; i++) {
        var b = document.createElement('button');
        b.className = 'key-btn';
        b.textContent = DEFAULT_KEYS[i] || '?';
        b.dataset.col = String(i);
        b.addEventListener('pointerdown', (function (col) { return function (e) { e.preventDefault(); Engine.addNote(col); }; })(i));
        row.appendChild(b);
      }
    },

    _renderKeyHint: function () {
      var el = document.getElementById('keyHint');
      if (!el) return;
      var keys = [];
      for (var i = 0; i < this.columns; i++) keys.push(DEFAULT_KEYS[i]);
      el.textContent = keys.join(' ');
    },

    _keyToColumn: function (key) {
      var up = key.toUpperCase();
      for (var i = 0; i < this.columns; i++) if (DEFAULT_KEYS[i] === up) return i;
      return -1;
    },

    _onKeyDown: function (e) {
      if (!UI || UI.currentScreen() !== 'engine') return;
      if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); this.togglePlay(); return; }
      if (e.key === 'Backspace') { e.preventDefault(); this.undoLast(); return; }
      var col = this._keyToColumn(e.key);
      if (col >= 0) { e.preventDefault(); this.addNote(col); }
    },

    addNote: function (col) {
      if (!this.audio.buffer) { UI.toast('اول فایل موسیقی را انتخاب کن'); return; }
      var t = this.audio.currentTime();
      if (t <= 0 && !this.audio.playing) t = 0;
      this.notes.push({ time: +t.toFixed(4), column: col });
      this.notes.sort(function (a, b) { return a.time - b.time; });
      this._flashKey(col);
      this._updateCount();
    },

    _flashKey: function (col) {
      var row = document.getElementById('keyRow');
      if (!row) return;
      var b = row.children[col];
      if (!b) return;
      b.classList.add('hit');
      setTimeout(function () { b.classList.remove('hit'); }, 110);
    },

    undoLast: function () {
      if (!this.notes.length) return;
      this.notes.pop();
      this._updateCount();
    },

    clearNotes: function () {
      if (!this.notes.length) return;
      if (!confirm('همه نوت‌ها پاک شوند؟')) return;
      this.notes = [];
      this._updateCount();
    },

    restart: function () {
      if (!this.audio.buffer) { UI.toast('اول فایل موسیقی را انتخاب کن'); return; }
      this.audio.stop();
      this.audio.play(0);
      this._updatePlayBtn();
      UI.toast('از ابتدا پخش می‌شود');
    },

    togglePlay: function () {
      if (!this.audio.buffer) { UI.toast('اول فایل موسیقی را انتخاب کن'); return; }
      if (this.audio.playing) this.audio.pause();
      else this.audio.play();
      this._updatePlayBtn();
    },

    _updatePlayBtn: function () {
      var b = document.getElementById('btnPlayPause');
      if (!b) return;
      b.textContent = this.audio.playing ? '⏸️ توقف' : '▶️ پلی';
    },

    _updateCount: function () {
      var el = document.getElementById('noteCount');
      if (el) el.textContent = String(this.notes.length);
    },

    saveLevel: function () {
      var name = (document.getElementById('levelName').value || '').trim();
      if (!name) { UI.toast('نام مرحله را وارد کن'); return; }
      if (!this.notes.length) { UI.toast('حداقل یک نوت ثبت کن'); return; }
      if (!this.audioBlob) { UI.toast('فایل موسیقی را انتخاب کن'); return; }

      // If content changed since last save, treat as a NEW level (never overwrite accidentally)
      var curSnapshot = JSON.stringify({ notes: this.notes, columns: this.columns, bpm: this.bpm, name: name, theme: this.theme, audio: this.audioFileName });
      var isSameAsLastSave = this._savedSnapshot === curSnapshot;
      var idToUse = (this.editingId && isSameAsLastSave) ? this.editingId : undefined;
      if (this.editingId && !isSameAsLastSave) {
        // user has modified — will create a new level
        this.editingId = null;
      }

      var level = {
        id: idToUse,
        name: name,
        columns: this.columns,
        bpm: this.bpm,
        theme: this.theme,
        notes: this.notes.slice(),
        audioFileName: this.audioFileName
      };
      Storage.saveLevelWithAudio(level, this.audioBlob).then(function (saved) {
        Engine.editingId = saved.id;
        Engine._savedSnapshot = JSON.stringify({ notes: Engine.notes, columns: Engine.columns, bpm: Engine.bpm, name: name, theme: Engine.theme, audio: Engine.audioFileName });
        UI.toast('مرحله ذخیره شد ✓ — برای مرحله جدید ➕ را بزن');
      }).catch(function (err) {
        console.error(err);
        UI.toast('خطا در ذخیره: ' + (err.message || err));
      });
    },

    _loop: function () {
      var self = this;
      function frame() {
        self._draw();
        self._raf = requestAnimationFrame(frame);
      }
      frame();
    },

    _draw: function () {
      var ctx = this.ctx;
      if (!ctx) return;
      var w = this.canvas.width / this._dpr;
      var h = this.canvas.height / this._dpr;
      ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var colW = w / this.columns;
      var hitY = h - 70;
      var theme = this.theme || '#22d3ee';
      var rgb = UI.hexToRgb(theme);
      var tr = function (a) { return 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + a + ')'; };

      // columns
      for (var i = 0; i < this.columns; i++) {
        ctx.fillStyle = tr(i % 2 === 0 ? 0.055 : 0.035);
        ctx.fillRect(i * colW, 0, colW, h);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(i * colW + 0.5, 0);
        ctx.lineTo(i * colW + 0.5, h);
        ctx.stroke();
      }

      // hit band
      var bandTop = hitY - 20;
      var bandH = 40;
      var bg2 = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandH);
      bg2.addColorStop(0, tr(0));
      bg2.addColorStop(0.5, tr(0.28));
      bg2.addColorStop(1, tr(0));
      ctx.fillStyle = bg2;
      ctx.fillRect(0, bandTop, w, bandH);
      ctx.strokeStyle = tr(0.6);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, bandTop + 0.5); ctx.lineTo(w, bandTop + 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, bandTop + bandH - 0.5); ctx.lineTo(w, bandTop + bandH - 0.5); ctx.stroke();

      // per-column target rings
      for (var ci = 0; ci < this.columns; ci++) {
        var tcx = ci * colW + colW / 2;
        var trr = Math.min(colW * 0.22, 18);
        ctx.strokeStyle = tr(0.8);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(tcx, hitY, trr, 0, Math.PI * 2); ctx.stroke();
      }

      // hit line
      ctx.strokeStyle = tr(0.9);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, hitY); ctx.lineTo(w, hitY); ctx.stroke();

      // notes
      var now = this.audio.currentTime();
      var pxPerSec = (h - 30) / NOTE_DISPLAY_WINDOW;
      var r = Math.min(colW * 0.30, 22);
      for (var n = 0; n < this.notes.length; n++) {
        var note = this.notes[n];
        var dt = note.time - now;
        var y = hitY - dt * pxPerSec;
        if (y < -r * 2 || y > h + r * 2) continue;
        var cx = note.column * colW + colW / 2;
        var near = Math.abs(dt) < 0.08;
        // glow
        var g = ctx.createRadialGradient(cx, y, 0, cx, y, r * 1.6);
        g.addColorStop(0, near ? 'rgba(251,191,36,0.85)' : tr(0.8));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, y, r * 1.6, 0, Math.PI * 2); ctx.fill();
        // outer boundary
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, y, r + 1.5, 0, Math.PI * 2); ctx.stroke();
        // inner colored ring
        ctx.strokeStyle = near ? '#fbbf24' : theme;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, y, r - 1, 0, Math.PI * 2); ctx.stroke();
        // disc
        ctx.fillStyle = near ? 'rgba(251,191,36,0.9)' : tr(0.85);
        ctx.beginPath(); ctx.arc(cx, y, r - 3.5, 0, Math.PI * 2); ctx.fill();
      }

      // time readout
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '13px Vazirmatn, sans-serif';
      var t = now.toFixed(2);
      var d = (this.audio.duration || 0).toFixed(2);
      ctx.fillText(t + ' / ' + d + 's', 10, 20);
      ctx.fillText('BPM ' + this.bpm, 10, 38);
    }
  };

  global.Engine = Engine;
})(window);
