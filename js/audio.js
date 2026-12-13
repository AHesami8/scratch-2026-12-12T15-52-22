/* AudioEngine: precise playback with Web Audio API + HTMLAudio fallback */
(function (global) {
  'use strict';

  function AudioEngine() {
    this.ctx = null;
    this.buffer = null;
    this.source = null;
    this.gain = null;
    this.startTime = 0;
    this.offset = 0;
    this.playing = false;
    this.duration = 0;
    this.onEnded = null;
  }

  AudioEngine.prototype._ensureCtx = function () {
    if (this.ctx) return this.ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    this.ctx = new AC();
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 1;
    this.gain.connect(this.ctx.destination);
    return this.ctx;
  };

  AudioEngine.prototype.loadArrayBuffer = function (arrayBuffer) {
    var self = this;
    var ctx = this._ensureCtx();
    return new Promise(function (resolve, reject) {
      // decodeAudioData callback style for old Safari
      var p = ctx.decodeAudioData(arrayBuffer, function (buf) {
        self.buffer = buf;
        self.duration = buf.duration;
        resolve(buf);
      }, function (err) { reject(err || new Error('decode failed')); });
      if (p && p.then) p.then(function (buf) { if (!self.buffer) { self.buffer = buf; self.duration = buf.duration; } resolve(buf); }).catch(reject);
    });
  };

  AudioEngine.prototype.loadFile = function (file) {
    var self = this;
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        self.loadArrayBuffer(reader.result).then(resolve).catch(reject);
      };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsArrayBuffer(file);
    });
  };

  AudioEngine.prototype.play = function (fromSeconds) {
    var self = this;
    if (!this.buffer) return;
    var ctx = this._ensureCtx();
    if (ctx.state === 'suspended') ctx.resume();
    this.stopSource();

    var startAt = (typeof fromSeconds === 'number') ? Math.max(0, fromSeconds) : this.offset;
    if (startAt >= this.duration) startAt = 0;

    var src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.gain);
    src.onended = function () {
      if (self.source === src) {
        self.playing = false;
        self.offset = self.duration;
        self.source = null;
        if (typeof self.onEnded === 'function') self.onEnded();
      }
    };
    src.start(0, startAt);
    this.source = src;
    this.startTime = ctx.currentTime - startAt;
    this.offset = startAt;
    this.playing = true;
  };

  AudioEngine.prototype.pause = function () {
    if (!this.playing) return;
    this.offset = this.currentTime();
    this.stopSource();
    this.playing = false;
  };

  AudioEngine.prototype.stop = function () {
    this.stopSource();
    this.playing = false;
    this.offset = 0;
  };

  AudioEngine.prototype.seek = function (sec) {
    var wasPlaying = this.playing;
    this.stopSource();
    this.offset = Math.max(0, Math.min(this.duration, sec));
    if (wasPlaying) this.play(this.offset);
  };

  AudioEngine.prototype.stopSource = function () {
    if (this.source) {
      try { this.source.onended = null; this.source.stop(); } catch (e) {}
      try { this.source.disconnect(); } catch (e) {}
      this.source = null;
    }
  };

  AudioEngine.prototype.currentTime = function () {
    if (!this.buffer) return 0;
    if (!this.playing || !this.ctx) return this.offset;
    var t = this.ctx.currentTime - this.startTime;
    if (t < 0) t = 0;
    if (t > this.duration) t = this.duration;
    return t;
  };

  AudioEngine.prototype.setVolume = function (v) {
    if (this.gain) this.gain.gain.value = Math.max(0, Math.min(1, v));
  };

  global.AudioEngine = AudioEngine;
})(window);
