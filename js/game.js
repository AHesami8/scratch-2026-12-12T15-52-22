/* Game: play a level with hit detection, scoring, combo, effects */
(function (global) {
  'use strict';

  var WINDOW_SECONDS = 2.2; // note travel time from spawn to hit line
  // Hit windows (doubled for easier gameplay)
  var PERFECT = 0.060;   // ±60ms  -> perfect
  var GOOD = 0.140;      // ±140ms -> good
  var MISS = 0.230;      // ±230ms -> hit registered (late/early but counts)
  var AUTO_MISS = 0.180; // note auto-missed if untouched for this long
  var KEY_KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y'];

  var Game = {
    audio: null,
    canvas: null,
    ctx: null,
    level: null,
    notes: [],
    columns: 4,
    bpm: 120,
    state: 'idle', // idle | countdown | playing | ended
    _raf: null,
    _dpr: 1,
    _startAt: 0, // audio time when play begins
    _countdownStart: 0,
    _countdownDur: 3,
    _lastFrame: 0,

    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    goodCount: 0,
    missCount: 0,
    badTapCount: 0,
    particles: [],
    flashes: [],
    feedbacks: [],
    shake: 0,
    _finished: false,

    init: function () {
      var self = this;
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new global.AudioEngine();
      this.audio.onEnded = function () { self._finish(); };

      this._resize();
      window.addEventListener('resize', function () { self._resize(); });
      if (window.ResizeObserver) {
        try {
          var ro = new ResizeObserver(function () { self._resize(); });
          var wrap = this.canvas.parentElement;
          if (wrap) ro.observe(wrap);
        } catch (e) {}
      }

      document.getElementById('btnStartGame').addEventListener('click', function () { self.startCountdown(); });
      document.getElementById('btnQuitGame').addEventListener('click', function () { self.quit(); });
      var backBtn = document.getElementById('btnBackToLevels');
      if (backBtn) backBtn.addEventListener('click', function () { self.quit(); });

      // input
      this.canvas.addEventListener('pointerdown', function (e) {
        if (self.state !== 'playing') return;
        e.preventDefault();
        var rect = self.canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var col = Math.floor(x / (rect.width / self.columns));
        if (col >= 0 && col < self.columns) self.hit(col);
      }, { passive: false });

      window.addEventListener('keydown', function (e) {
        if (UI.currentScreen() !== 'game' || self.state !== 'playing') return;
        var up = e.key.toUpperCase();
        var idx = KEY_KEYS.indexOf(up);
        if (idx >= 0 && idx < self.columns) { e.preventDefault(); self.hit(idx); }
      });
    },

    _resize: function () {
      if (!this.canvas) return;
      var rect = this.canvas.getBoundingClientRect();
      var maxDpr = (global.UI && UI.Perf && UI.Perf.enabled()) ? 1 : 2;
      this._dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      this.canvas.width = Math.max(1, Math.floor(rect.width * this._dpr));
      this.canvas.height = Math.max(1, Math.floor(rect.height * this._dpr));
    },

    start: function (level) {
      var self = this;
      this.level = level;
      this.columns = level.columns || 4;
      this.bpm = level.bpm || 120;
      this.theme = level.theme || '#22d3ee';
      this.notes = (level.notes || []).map(function (n) {
        return { time: n.time, column: n.column, hit: false, judged: false };
      }).sort(function (a, b) { return a.time - b.time; });
      this.state = 'idle';
      this._finished = false;
      this.score = 0; this.combo = 0; this.maxCombo = 0;
      this.perfectCount = 0; this.goodCount = 0; this.missCount = 0;
      this.particles = []; this.flashes = []; this.feedbacks = []; this.shake = 0;
      this.badTapCount = 0;
      this._lastFrame = 0;
      this._pendingStart = false;

      // Force canvas resize after screen is displayed
      this._resize();
      var selfResize = this;
      requestAnimationFrame(function () { requestAnimationFrame(function () { selfResize._resize(); }); });
      document.getElementById('gameTitle').textContent = level.name || 'بازی';
      this._updateHud();

      // load audio from dataURL
      var overlay = document.getElementById('gameOverlay');
      overlay.classList.remove('hidden');
      document.getElementById('overlayTitle').textContent = 'آماده‌ای؟';
      var sb = document.getElementById('btnStartGame');
      sb.textContent = 'شروع';
      sb.style.display = 'inline-block';
      var backBtn = document.getElementById('btnBackToLevels');
      if (backBtn) backBtn.style.display = 'none';
      document.getElementById('overlayText').textContent = level.name + '\n' + this.notes.length + ' نوت';

      // Load audio blob from IndexedDB
      if (!this.audio.buffer) {
        document.getElementById('overlayText').textContent = level.name + '\n' + this.notes.length + ' نوت\n⏳ در حال بارگذاری صدا...';
        Storage.getLevelAudio(level.id).then(function (blob) {
          if (!blob) {
            UI.toast('فایل صوتی این مرحله پیدا نشد');
            var ot = document.getElementById('overlayText');
            if (ot) ot.textContent = level.name + '\n' + self.notes.length + ' نوت\n⚠️ فایل صوتی موجود نیست — مرحله را دوباره بساز';
            return null;
          }
          return blob.arrayBuffer().then(function (buf) { return self.audio.loadArrayBuffer(buf); });
        }).then(function () {
          var ot = document.getElementById('overlayText');
          if (ot) ot.textContent = level.name + '\n' + self.notes.length + ' نوت\n✅ آماده — شروع کن!';
          if (self._pendingStart && self.audio.buffer) { self._pendingStart = false; self.startCountdown(); }
        }).catch(function (err) {
          console.error(err);
          UI.toast('خطا در بارگذاری صدا');
          var ot = document.getElementById('overlayText');
          if (ot) ot.textContent = level.name + '\n❌ خطا در بارگذاری صدا';
        });
      } else {
        document.getElementById('overlayText').textContent = level.name + '\n' + this.notes.length + ' نوت\n✅ آماده';
      }

      this._loopStart();
    },

    startCountdown: function () {
      if (!this.audio.buffer) {
        // queue: when audio loads, auto-start
        this._pendingStart = true;
        UI.toast('صدا هنوز آماده نیست — پس از بارگذاری خودکار شروع می‌شود');
        return;
      }
      document.getElementById('gameOverlay').classList.add('hidden');
      this.state = 'countdown';
      this._countdownStart = performance.now();
      this._countdownDur = 3;
    },

    _loopStart: function () {
      if (this._raf) return;
      var self = this;
      function frame(ts) {
        self._tick(ts);
        self._draw(ts);
        self._raf = requestAnimationFrame(frame);
      }
      this._raf = requestAnimationFrame(frame);
    },

    _loopStop: function () {
      if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
    },

    _tick: function (ts) {
      var now = ts / 1000;
      var dt = this._lastFrame ? Math.min(0.05, now - this._lastFrame) : 0;
      this._lastFrame = now;

      if (this.state === 'countdown') {
        var elapsed = (performance.now() - this._countdownStart) / 1000;
        var remain = this._countdownDur - elapsed;
        var tEl = document.getElementById('overlayTitle');
        var overlay = document.getElementById('gameOverlay');
        if (remain > 0) {
          overlay.classList.remove('hidden');
          tEl.textContent = String(Math.ceil(remain));
          document.getElementById('overlayText').textContent = '';
          document.getElementById('btnStartGame').style.display = 'none';
        } else {
          overlay.classList.add('hidden');
          this.state = 'playing';
          this._startAt = 0;
          this.audio.play(0);
          // give a tiny head start offset of 0 to align
        }
      }

      if (this.state === 'playing') {
        var at = this.audio.currentTime();
        // auto-miss notes that passed their window
        for (var i = 0; i < this.notes.length; i++) {
          var n = this.notes[i];
          if (n.judged) continue;
          if (at - n.time > AUTO_MISS) {
            n.judged = true;
            n.hit = false;
            this._onMiss(n);
          }
        }
        // check end (fallback if onended didn't fire)
        if (this.audio.duration && at >= this.audio.duration - 0.06) {
          this._finish();
        }
      }

      // update particles
      for (var p = this.particles.length - 1; p >= 0; p--) {
        var pt = this.particles[p];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 900 * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(p, 1);
      }
      for (var f = this.flashes.length - 1; f >= 0; f--) {
        this.flashes[f].life -= dt;
        if (this.flashes[f].life <= 0) this.flashes.splice(f, 1);
      }
      for (var fb = this.feedbacks.length - 1; fb >= 0; fb--) {
        this.feedbacks[fb].life -= dt;
        if (this.feedbacks[fb].life <= 0) this.feedbacks.splice(fb, 1);
      }
      this.shake = Math.max(0, this.shake - dt * 3);
    },

    hit: function (col) {
      if (this.state !== 'playing') return;
      var at = this.audio.currentTime();
      var best = null, bestDt = Infinity;
      for (var i = 0; i < this.notes.length; i++) {
        var n = this.notes[i];
        if (n.judged || n.column !== col) continue;
        var dt = Math.abs(n.time - at);
        if (dt <= MISS && dt < bestDt) { bestDt = dt; best = n; }
      }
      this.flashes.push({ column: col, life: 0.22, max: 0.22 });
      if (!best) {
        // empty press → score penalty + combo reset
        this.combo = 0;
        this.badTapCount++;
        this.score = Math.max(0, this.score - 20);
        this._pushFeedback(col, '-20', '#ef4444');
        this.shake = Math.max(this.shake, 0.15);
        this._updateHud();
        return;
      }
      best.judged = true;
      best.hit = true;
      if (bestDt <= PERFECT) {
        this.perfectCount++;
        this.score += 100 + Math.min(this.combo, 50) * 2;
        this.combo++;
        this._burst(best, '#fbbf24');
        if (!(global.UI && UI.Perf && UI.Perf.enabled())) this.shake = Math.max(this.shake, 0.4);
      } else if (bestDt <= GOOD) {
        this.goodCount++;
        this.score += 50 + Math.min(this.combo, 50);
        this.combo++;
        this._burst(best, '#34d399');
      } else {
        this.missCount++;
        this.score += 10;
        this.combo = 0;
        this._burst(best, '#ef4444');
        this._pushFeedback(best.column, 'Miss', '#ef4444');
      }
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this._updateHud();
    },

    _onMiss: function (n) {
      this.missCount++;
      this.combo = 0;
      this._pushFeedback(n.column, 'MISS', '#ef4444');
      this._updateHud();
    },

    _pushFeedback: function (column, text, color) {
      this.feedbacks.push({ column: column, text: text, color: color, life: 0.7, max: 0.7 });
      if (this.feedbacks.length > 30) this.feedbacks.shift();
    },

    _burst: function (n, color) {
      if (global.UI && UI.Perf && UI.Perf.enabled()) return;
      var self = this;
      var w = this.canvas.width / this._dpr;
      var h = this.canvas.height / this._dpr;
      var colW = w / this.columns;
      var hitY = h - 80;
      var cx = n.column * colW + colW / 2;
      for (var i = 0; i < 14; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 120 + Math.random() * 260;
        this.particles.push({
          x: cx, y: hitY,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 80,
          life: 0.5 + Math.random() * 0.4,
          color: color
        });
      }
    },

    _updateHud: function () {
      document.getElementById('liveScore').textContent = String(this.score);
      document.getElementById('liveCombo').textContent = String(this.combo);
      var total = this.perfectCount + this.goodCount + this.missCount;
      var acc = total === 0 ? 100 : Math.round(((this.perfectCount + this.goodCount * 0.6) / total) * 100);
      document.getElementById('liveAcc').textContent = acc + '%';
    },

    _finish: function () {
      if (this._finished) return;
      this._finished = true;
      if (this.state === 'ended') return;
      this.state = 'ended';
      try { this.audio.pause(); } catch (e) {}
      // force-miss remaining
      for (var i = 0; i < this.notes.length; i++) {
        var n = this.notes[i];
        if (!n.judged) { n.judged = true; this.missCount++; }
      }
      var totalHits = this.perfectCount + this.goodCount + this.missCount;
      var acc = totalHits === 0 ? 0 : Math.round(((this.perfectCount + this.goodCount * 0.6) / totalHits) * 100);
      var grade = 'D';
      if (acc >= 95) grade = 'S';
      else if (acc >= 85) grade = 'A';
      else if (acc >= 70) grade = 'B';
      else if (acc >= 50) grade = 'C';

      var overlay = document.getElementById('gameOverlay');
      overlay.classList.remove('hidden');
      document.getElementById('overlayTitle').textContent = '🏁 پایان مرحله';
      var html =
        '<div class="result-grid">' +
        '  <div class="grade grade-' + grade + '">' + grade + '</div>' +
        '  <div class="result-row"><span>امتیاز</span><b>' + this.score + '</b></div>' +
        '  <div class="result-row"><span>دقت</span><b>' + acc + '%</b></div>' +
        '  <div class="result-row"><span>بالاترین Combo</span><b>' + this.maxCombo + '</b></div>' +
        '  <div class="result-row perfect"><span>Perfect</span><b>' + this.perfectCount + '</b></div>' +
        '  <div class="result-row good"><span>Good</span><b>' + this.goodCount + '</b></div>' +
        '  <div class="result-row miss"><span>Miss</span><b>' + this.missCount + '</b></div>' +
        '  <div class="result-row miss"><span>کلیک اشتباه</span><b>' + this.badTapCount + '</b></div>' +
        '</div>';
      var overlayText = document.getElementById('overlayText');
      overlayText.innerHTML = html;
      var btn = document.getElementById('btnStartGame');
      btn.textContent = '🔁 تلاش مجدد';
      btn.style.display = 'inline-block';

      var backBtn = document.getElementById('btnBackToLevels');
      if (backBtn) backBtn.style.display = 'inline-block';

      if (this.level && this.level.id) {
        var isBest = Storage.setBestScore(this.level.id, {
          score: this.score, acc: acc, maxCombo: this.maxCombo, at: Date.now()
        });
        if (isBest) UI.toast('رکورد جدید! 🎉');
      }
      this._updateHud();
    },

    quit: function () {
      this.audio.stop();
      this._loopStop();
      this.state = 'idle';
      UI.showScreen('levels');
    },

    _draw: function (ts) {
      var ctx = this.ctx;
      if (!ctx) return;
      var w = this.canvas.width / this._dpr;
      var h = this.canvas.height / this._dpr;
      ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var perf = global.UI && UI.Perf && UI.Perf.enabled();
      var theme = this.theme || '#22d3ee';
      var themeRgb = UI.hexToRgb(theme);
      var themeRgba = function (a) { return 'rgba(' + themeRgb.r + ',' + themeRgb.g + ',' + themeRgb.b + ',' + a + ')'; };
      var accentRgb = UI.hexToRgb('#fbbf24');
      var accentRgba = function (a) { return 'rgba(' + accentRgb.r + ',' + accentRgb.g + ',' + accentRgb.b + ',' + a + ')'; };

      var shakeX = perf ? 0 : (Math.random() - 0.5) * this.shake * 14;
      var shakeY = perf ? 0 : (Math.random() - 0.5) * this.shake * 14;
      ctx.save();
      ctx.translate(shakeX, shakeY);

      // beat pulse background (themed)
      var t = this.state === 'playing' ? this.audio.currentTime() : 0;
      var beat = (t * this.bpm / 60) % 1;
      var env = perf ? 0.35 : Math.pow(1 - beat, 2.2);
      var bg = ctx.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, Math.max(w, h) * 0.8);
      bg.addColorStop(0, themeRgba((0.12 + env * 0.32).toFixed(3)));
      bg.addColorStop(1, 'rgba(7,7,15,1)');
      ctx.fillStyle = bg;
      ctx.fillRect(-20, -20, w + 40, h + 40);

      var colW = w / this.columns;
      var hitY = h - 80;

      // columns
      for (var i = 0; i < this.columns; i++) {
        ctx.fillStyle = themeRgba(i % 2 === 0 ? 0.055 : 0.035);
        ctx.fillRect(i * colW, 0, colW, h);
        ctx.strokeStyle = 'rgba(255,255,255,0.07)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(i * colW + 0.5, 0); ctx.lineTo(i * colW + 0.5, h); ctx.stroke();
      }

      // ===== HIT ZONE BAND (تارگت اصلی) =====
      var bandTop = hitY - 22;
      var bandH = 44;
      // band fill
      var bandGrad = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandH);
      bandGrad.addColorStop(0, themeRgba(0.0));
      bandGrad.addColorStop(0.5, themeRgba(0.28 + env * 0.25));
      bandGrad.addColorStop(1, themeRgba(0.0));
      ctx.fillStyle = bandGrad;
      ctx.fillRect(0, bandTop, w, bandH);
      // band borders (top & bottom)
      ctx.strokeStyle = themeRgba(0.55 + env * 0.35);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, bandTop + 0.5); ctx.lineTo(w, bandTop + 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, bandTop + bandH - 0.5); ctx.lineTo(w, bandTop + bandH - 0.5); ctx.stroke();

      // per-column target rings on hit line
      for (var ci = 0; ci < this.columns; ci++) {
        var tcx = ci * colW + colW / 2;
        var tr = Math.min(colW * 0.22, 20);
        // outer ring
        ctx.strokeStyle = themeRgba(0.75 + env * 0.2);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(tcx, hitY, tr, 0, Math.PI * 2); ctx.stroke();
        // inner dot
        ctx.fillStyle = themeRgba(0.35);
        ctx.beginPath(); ctx.arc(tcx, hitY, tr * 0.32, 0, Math.PI * 2); ctx.fill();
      }

      // hit line
      ctx.strokeStyle = themeRgba(0.85);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, hitY); ctx.lineTo(w, hitY); ctx.stroke();

      // hit flashes
      if (!perf) {
        for (var f = 0; f < this.flashes.length; f++) {
          var fl = this.flashes[f];
          var a = fl.life / fl.max;
          var x0 = fl.column * colW;
          var g = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandH);
          g.addColorStop(0, themeRgba(0));
          g.addColorStop(0.5, themeRgba(0.65 * a));
          g.addColorStop(1, themeRgba(0));
          ctx.fillStyle = g;
          ctx.fillRect(x0, bandTop, colW, bandH);
        }
      }

      // notes with clear visual ring boundary
      if (this.state === 'playing' || this.state === 'countdown' || this.state === 'ended') {
        var at = this.audio.currentTime();
        var pxPerSec = (h - 30) / WINDOW_SECONDS;
        var r = Math.min(colW * 0.30, 22);
        for (var n = 0; n < this.notes.length; n++) {
          var note = this.notes[n];
          if (note.judged) continue;
          var dt = note.time - at;
          if (dt > WINDOW_SECONDS + 0.5) continue;
          if (dt < -AUTO_MISS - 0.1) continue;
          var y = hitY - dt * pxPerSec;
          if (y < -r * 2 || y > h + r * 2) continue;
          var cx = note.column * colW + colW / 2;
          var near = Math.abs(dt) < 0.09;
          var noteColor = near ? '#fbbf24' : theme;
          // glow
          if (!perf) {
            var gg = ctx.createRadialGradient(cx, y, 0, cx, y, r * 1.8);
            gg.addColorStop(0, near ? accentRgba(0.9) : themeRgba(0.85));
            gg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = gg;
            ctx.beginPath(); ctx.arc(cx, y, r * 1.8, 0, Math.PI * 2); ctx.fill();
          }
          // outer boundary ring (important: shows target zone)
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, y, r + 1.5, 0, Math.PI * 2); ctx.stroke();
          // inner ring (colored border)
          ctx.strokeStyle = near ? '#fbbf24' : noteColor;
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(cx, y, r - 1, 0, Math.PI * 2); ctx.stroke();
          // filled disc
          ctx.fillStyle = near ? accentRgba(0.9) : themeRgba(0.85);
          ctx.beginPath(); ctx.arc(cx, y, r - 3.5, 0, Math.PI * 2); ctx.fill();
          // highlight dot
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath(); ctx.arc(cx - r * 0.32, y - r * 0.32, r * 0.22, 0, Math.PI * 2); ctx.fill();
        }
      }

      // feedback texts (Perfect/Miss/-20)
      for (var fbi = 0; fbi < this.feedbacks.length; fbi++) {
        var fbk = this.feedbacks[fbi];
        var prog = 1 - fbk.life / fbk.max; // 0..1
        var fx = fbk.column * colW + colW / 2;
        var fy = hitY - 40 - prog * 70;
        ctx.globalAlpha = Math.max(0, 1 - prog);
        ctx.fillStyle = fbk.color;
        ctx.font = 'bold 20px Vazirmatn, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(fbk.text, fx, fy);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'start';

      // particles
      for (var p = 0; p < this.particles.length; p++) {
        var pt = this.particles[p];
        var la = Math.max(0, pt.life);
        ctx.globalAlpha = Math.min(1, la * 2);
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    }
  };

  global.Game = Game;
})(window);
