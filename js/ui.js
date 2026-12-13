/* UI helpers: screen switching, toast, modal, beat pulse */
(function (global) {
  'use strict';

  var currentScreen = 'menu';

  // Performance mode (persisted)
  var PERF_KEY = 'rhythmforge.perf';
  var Perf = {
    enabled: function () {
      try { return localStorage.getItem(PERF_KEY) === '1'; } catch (e) { return false; }
    },
    set: function (on) {
      try { localStorage.setItem(PERF_KEY, on ? '1' : '0'); } catch (e) {}
      document.documentElement.classList.toggle('perf-mode', !!on);
    },
    init: function () { this.set(this.enabled()); }
  };

  // Theme helper: derive colors from level.theme (hex)
  function hexToRgb(h) {
    if (!h) return { r: 34, g: 211, b: 238 };
    h = h.replace('#', '');
    if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return { r: 34, g: 211, b: 238 };
    return { r: (n>>16)&255, g: (n>>8)&255, b: n&255 };
  }
  function rgba(hex, a) {
    var c = hexToRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
  }

  function showScreen(name) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.toggle('active', screens[i].id === 'screen-' + name);
    }
    currentScreen = name;
    // Critical: after the screen becomes visible, notify listeners so canvases resize
    if (global.onScreenChange) global.onScreenChange(name);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        try { window.dispatchEvent(new Event('resize')); } catch (e) {}
        if (name === 'game' && global.Game && Game._resize) Game._resize();
        if (name === 'engine' && global.Engine && Engine._resize) Engine._resize();
      });
    });
  }

  var toastTimer = null;
  function toast(msg, ms) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 2200);
  }

  function openHelp() {
    var m = document.getElementById('helpModal');
    if (m) m.classList.add('open');
  }
  function closeHelp() {
    var m = document.getElementById('helpModal');
    if (m) m.classList.remove('open');
  }

  // Beat pulse: given audio engine + bpm, drive #menuPulse opacity
  var pulseRAF = null;
  function startMenuPulse(audio, bpm) {
    var el = document.getElementById('menuPulse');
    if (!el) return;
    stopMenuPulse();
    var bpmLocal = bpm || 120;
    function frame() {
      var t = audio && audio.playing ? audio.currentTime() : (performance.now() / 1000);
      var beat = (t * bpmLocal / 60) % 1;
      var env = Math.pow(1 - beat, 2.2);
      el.style.opacity = (0.18 + env * 0.85).toFixed(3);
      pulseRAF = requestAnimationFrame(frame);
    }
    frame();
  }
  function stopMenuPulse() {
    if (pulseRAF) { cancelAnimationFrame(pulseRAF); pulseRAF = null; }
  }

  global.UI = {
    Perf: Perf,
    hexToRgb: hexToRgb,
    rgba: rgba,
    showScreen: showScreen,
    currentScreen: function () { return currentScreen; },
    toast: toast,
    openHelp: openHelp,
    closeHelp: closeHelp,
    startMenuPulse: startMenuPulse,
    stopMenuPulse: stopMenuPulse
  };
})(window);
