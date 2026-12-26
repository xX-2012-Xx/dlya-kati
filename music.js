'use strict';

// Спокойная колыбельная-шкатулка: мягкие аккорды-«подушка» и хрустальная мелодия.
// Весь звук синтезируется в Web Audio API — без внешних файлов и запросов.
window.Melody = (function () {
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const BEAT = 60 / 66; // неспешный темп

  // 8 тактов по 4 доли: F | Am7 | Bbmaj7 | C6 | F | Dm7 | Gm7 | C7sus4
  const CHORDS = [
    [53, 57, 60, 64],
    [45, 52, 55, 60],
    [46, 53, 57, 62],
    [48, 55, 57, 64],
    [53, 57, 60, 64],
    [50, 57, 60, 65],
    [55, 58, 62, 65],
    [48, 55, 58, 60],
  ];

  // Мелодия: для каждого такта — [доля_в_такте (0..3), нота, громкость].
  const BARS = [
    [[0, 84, 0.8], [1, 81, 0.64], [2, 77, 0.68], [2.5, 79, 0.6], [3, 81, 0.64]],
    [[0, 76, 0.68], [1, 79, 0.62], [2, 84, 0.78], [3, 81, 0.58]],
    [[0, 86, 0.8], [1, 84, 0.68], [2, 81, 0.68], [2.5, 79, 0.58], [3, 77, 0.64]],
    [[0, 79, 0.68], [1, 81, 0.62], [2, 79, 0.58], [2.5, 76, 0.56], [3, 74, 0.62]],
    [[0, 84, 0.8], [1, 81, 0.64], [2, 77, 0.68], [2.5, 79, 0.6], [3, 81, 0.64]],
    [[0, 86, 0.8], [1, 84, 0.68], [2, 81, 0.62], [2.5, 79, 0.58], [3, 74, 0.62]],
    [[0, 82, 0.76], [1, 81, 0.6], [2, 79, 0.68], [2.5, 77, 0.58], [3, 74, 0.6]],
    [[0, 72, 0.7], [1, 77, 0.62], [2, 79, 0.6], [2.5, 81, 0.6], [3, 84, 0.7]],
  ];

  // Редкие хрустальные «звёздочки»: [такт, доля, нота, громкость].
  const SPARKS = [
    [1, 1.5, 96, 0.22], [1, 3.5, 91, 0.17], [3, 1.5, 93, 0.19], [3, 3.5, 96, 0.17],
    [5, 1.5, 98, 0.19], [5, 3.5, 93, 0.17], [7, 1.5, 96, 0.19], [7, 3.5, 91, 0.17],
  ];

  function Melody() {
    this.ctx = null;
    this.playing = false;
    this._timer = null;
    this._beat = 0;
    this._nextT = 0;
    this.onchange = null;
  }

  Melody.prototype._setup = function () {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    this.master = master;

    // мягкий компрессор, чтобы аккорды и мелодия не спорили
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.35;
    comp.connect(master);

    // шина мелодии: лёгкий фильтр, сухой сигнал и эхо-«хвост»
    const mel = ctx.createGain();
    mel.gain.value = 0.9;
    const melLP = ctx.createBiquadFilter();
    melLP.type = 'lowpass';
    melLP.frequency.value = 3400;
    melLP.Q.value = 0.4;
    mel.connect(melLP);
    melLP.connect(comp);
    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = 0.44;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    melLP.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(comp);
    this.mel = mel;

    // шина аккордов-«подушки»
    const pad = ctx.createGain();
    pad.gain.value = 0.55;
    const padLP = ctx.createBiquadFilter();
    padLP.type = 'lowpass';
    padLP.frequency.value = 780;
    padLP.Q.value = 0.3;
    pad.connect(padLP);
    padLP.connect(comp);
    this.pad = pad;

    return true;
  };

  // Хрустальная нотка: основной тон и тихие обертоны с быстрой атакой и долгим затуханием.
  Melody.prototype._pluck = function (m, time, vel, spark) {
    const ctx = this.ctx;
    const f = midi(m);
    const g = ctx.createGain();
    const peak = (spark ? 0.1 : 0.22) * vel;
    const dur = spark ? 1.9 : 2.5;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0006, time + dur);

    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = (Math.random() - 0.5) * 0.5;
      g.connect(pan);
      pan.connect(this.mel);
    } else {
      g.connect(this.mel);
    }

    for (const [mult, amp] of [[1, 1], [2, 0.32], [3, 0.1], [4.02, 0.04]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mult;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og);
      og.connect(g);
      o.start(time);
      o.stop(time + dur + 0.05);
    }
  };

  // Мягкий аккорд: медленная атака, тёплые синус и треугольник.
  Melody.prototype._pad = function (notes, time, dur) {
    const ctx = this.ctx;
    const atk = 1.3;
    const rel = 2.4;
    for (const m of notes) {
      const f = midi(m);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.075, time + atk);
      g.gain.setValueAtTime(0.075, time + dur);
      g.gain.exponentialRampToValueAtTime(0.0004, time + dur + rel);
      g.connect(this.pad);
      for (const [type, det, amp] of [['sine', -5, 0.7], ['triangle', 6, 0.5]]) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = det;
        const og = ctx.createGain();
        og.gain.value = amp;
        o.connect(og);
        og.connect(g);
        o.start(time);
        o.stop(time + dur + rel + 0.1);
      }
    }
  };

  Melody.prototype._tick = function () {
    if (!this.playing || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    let guard = 0;
    while (this._nextT < ctx.currentTime + 0.32 && guard++ < 8) {
      const b = this._beat % 32;
      const bar = b >> 2;
      const inBar = b & 3;
      const bt = this._nextT;
      if (inBar === 0) this._pad(CHORDS[bar], bt, BEAT * 4);
      for (const [at, m, v] of BARS[bar]) {
        if (at >= inBar && at < inBar + 1) this._pluck(m, bt + (at - inBar) * BEAT, v, false);
      }
      for (const [sb, at, m, v] of SPARKS) {
        if (sb === bar && at >= inBar && at < inBar + 1) this._pluck(m, bt + (at - inBar) * BEAT, v, true);
      }
      this._nextT += BEAT;
      this._beat++;
    }
  };

  Melody.prototype.start = function () {
    if (!this.ctx && !this._setup()) return false;
    const ctx = this.ctx;
    const go = () => {
      if (this.playing) return;
      this.playing = true;
      if (this.onchange) this.onchange();
      const now = ctx.currentTime;
      const g = this.master.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.exponentialRampToValueAtTime(0.6, now + 1.4);
      this._beat = 0;
      this._nextT = now + 0.3;
      if (!this._timer) this._timer = setInterval(() => this._tick(), 90);
      this._tick();
    };
    if (ctx.state === 'suspended') ctx.resume().then(go).catch(() => {});
    else go();
    return true;
  };

  Melody.prototype.pause = function () {
    if (!this.ctx || !this.playing) return;
    this.playing = false;
    if (this.onchange) this.onchange();
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const g = this.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.exponentialRampToValueAtTime(0.0001, now + 0.45);
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    setTimeout(() => {
      if (!this.playing && ctx.state === 'running') ctx.suspend().catch(() => {});
    }, 600);
  };

  return Melody;
})();
