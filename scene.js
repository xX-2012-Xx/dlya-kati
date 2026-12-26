'use strict';

(function () {
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false });
  const TAU = Math.PI * 2;
  const FRAME = Art.FRAME;
  const MOON = Art.MOON;
  // букет немного уменьшен и опущен, чтобы луна была хорошо видна
  const BQ = { scale: 0.92, dx: 28.3, dy: 60 };
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Вступление растянуто во столько раз (1.5 — в полтора раза медленнее).
  const INTRO_SLOW = 1.5;
  // Облегчённый режим для телефонов и слабых устройств.
  const LITE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    Math.min(window.innerWidth || 9999, window.innerHeight || 9999) < 640 ||
    (navigator.deviceMemory && navigator.deviceMemory <= 2);

  const state = {
    w: 0, h: 0, dpr: 1, s: 1, ox: 0, oy: 0,
    bounds: { xMin: 0, xMax: 576, yMin: 0, yMax: 1024 },
    reduced,
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- луна: процедурная, в кэше ----------
  const MOON_N = LITE ? 640 : 896;
  const moonCanvas = Moon.render(MOON_N);
  const moonR = MOON.r * (MOON_N / 2) / (MOON_N / 2 - 6);

  // сияние вокруг луны — один раз в кэш, чтобы не строить градиенты каждый кадр
  const GLOW_G = MOON.r * 3.4;
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = Math.ceil(GLOW_G * 2 * 1.25);
  (function () {
    const g = glowCanvas.getContext('2d');
    g.scale(glowCanvas.width / (GLOW_G * 2), glowCanvas.width / (GLOW_G * 2));
    g.translate(GLOW_G, GLOW_G);
    let gr = g.createRadialGradient(0, 0, MOON.r * 0.9, 0, 0, MOON.r * 3.4);
    gr.addColorStop(0, 'rgba(196,214,255,0.42)');
    gr.addColorStop(0.32, 'rgba(140,170,242,0.16)');
    gr.addColorStop(1, 'rgba(80,110,200,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, MOON.r * 3.4, 0, TAU);
    g.fill();
    gr = g.createRadialGradient(0, 0, MOON.r * 0.9, 0, 0, MOON.r * 1.4);
    gr.addColorStop(0, 'rgba(255,247,228,0.4)');
    gr.addColorStop(0.55, 'rgba(226,234,255,0.1)');
    gr.addColorStop(1, 'rgba(200,220,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, MOON.r * 1.4, 0, TAU);
    g.fill();
  })();

  // ---------- фоновые ветки сакуры: гладкие, приглушённые ----------
  const BR_RES = 2;
  const branchCanvas = document.createElement('canvas');
  branchCanvas.width = FRAME.w * BR_RES;
  branchCanvas.height = FRAME.h * BR_RES;
  (function () {
    const g = branchCanvas.getContext('2d');
    g.scale(BR_RES, BR_RES);
    Art.drawBackBranches(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(8,13,32,0.5)';
    g.fillRect(0, 0, branchCanvas.width, branchCanvas.height);
    g.globalCompositeOperation = 'source-over';
  })();

  // ---------- букет → мозаика из стразов ----------
  const smooth = document.createElement('canvas');
  smooth.width = FRAME.w;
  smooth.height = FRAME.h;
  Art.drawBouquet(smooth.getContext('2d'));

  const art = Mosaic.build(smooth, {
    cell: 2.4, res: 2.5, alphaMin: 16, sat: 1.16, boost: 1.07,
    jitter: 0.1, sparkleRate: 0.006, seed: 77, sampleMul: LITE ? 0.42 : 1,
  });

  (function shuffle(a) {
    const r = Mosaic.rng(5);
    for (let i = a.length - 1; i > 0; i--) {
      const j = (r() * (i + 1)) | 0;
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
  })(art.sparkles);
  art.sparkles.length = Math.min(art.sparkles.length, LITE ? 70 : 150);

  // ---------- частицы, из которых собирается букет ----------
  const FLY = { cx: 296, cy: 304, start: 0.45, end: 2.3 };
  const fly = [];
  (function buildFly() {
    const r = Mosaic.rng(303);
    const maxD = 384;
    for (const s of art.samples) {
      const tx = BQ.dx + s.x * BQ.scale;
      const ty = BQ.dy + s.y * BQ.scale;
      const d = Math.hypot(tx - FLY.cx, ty - FLY.cy);
      const land = 0.98 + clamp(d / maxD, 0, 1) * 1.12 + (r() - 0.5) * 0.16;
      const dur = 0.85 + r() * 0.5;
      let t0 = land - dur;
      if (t0 < 0.45) t0 = 0.45;
      let sx, sy;
      if (r() < 0.55) {
        // снизу, из-за нижнего края кадра
        sx = FLY.cx + (r() - 0.5) * 620;
        sy = 730 + r() * 300;
      } else {
        const a = r() * TAU;
        const rad = 300 + r() * 200;
        sx = FLY.cx + Math.cos(a) * rad;
        sy = FLY.cy + Math.sin(a) * rad;
      }
      const curl = 0.6 + r() * 0.85;
      const size = 0.9 + s.lum * 0.9 + r() * 0.5;
      const mixTo = 0.08 + s.lum * 0.24;
      const cr = Math.round(s.r + (255 - s.r) * mixTo);
      const cg = Math.round(s.g + (255 - s.g) * mixTo);
      const cb = Math.round(s.b + (255 - s.b) * mixTo * 0.9);
      fly.push({ tx, ty, sx, sy, t0, dur, curl, size, col: 'rgb(' + cr + ',' + cg + ',' + cb + ')' });
    }
  })();

  // ---------- «кристаллизация» мозаики: тайлы проявляются вслед за бусинами ----------
  const REV = { t0: 0.98, span: 1.12, fade: LITE ? 0.09 : 0.13 };
  const revealCv = document.createElement('canvas');
  revealCv.width = art.canvas.width;
  revealCv.height = art.canvas.height;
  const rctx = revealCv.getContext('2d');
  const TC = LITE ? 8 : 4; // ячеек мозаики в одном тайле (на телефоне крупнее — меньше работы)
  const tiles = [];
  (function buildTiles() {
    const r = Mosaic.rng(515);
    const nx = Math.ceil(art.cols / TC);
    const ny = Math.ceil(art.rows / TC);
    const maxD = 384;
    for (let ty = 0; ty < ny; ty++) {
      for (let tx = 0; tx < nx; tx++) {
        const cxL = (tx * TC + TC / 2) * art.cell;
        const cyL = (ty * TC + TC / 2) * art.cell;
        const d = Math.hypot(BQ.dx + cxL * BQ.scale - FLY.cx, BQ.dy + cyL * BQ.scale - FLY.cy);
        const t = REV.t0 + clamp(d / maxD, 0, 1) * REV.span + (r() - 0.5) * 0.09;
        const px0 = tx * TC * art.cpx;
        const py0 = ty * TC * art.cpx;
        const sw = Math.min(TC, art.cols - tx * TC) * art.cpx;
        const sh = Math.min(TC, art.rows - ty * TC) * art.cpx;
        tiles.push({
          t, started: -1,
          sx: px0, sy: py0, sw, sh,
          lx: px0 / art.res, ly: py0 / art.res, lw: sw / art.res, lh: sh / art.res,
        });
      }
    }
    tiles.sort((a, b) => a.t - b.t);
  })();
  let tileIdx = 0;
  const popping = [];

  // ---------- спрайты падающих лепестков (гладкие, 128×128) ----------
  const petalSprites = [0, 1, 2, 3, 4].map(function (n) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    Art.drawFallingPetal(c.getContext('2d'), Art.PALETTES[n % 3], n);
    return c;
  });

  // ---------- звёзды на фоне ----------
  let stars = [];
  function makeStars() {
    stars = [];
    const r = Mosaic.rng(42);
    const count = clamp(Math.round((state.w * state.h) / (LITE ? 15000 : 7500)), 40, LITE ? 200 : 460);
    const tints = ['#ffffff', '#e6eeff', '#fff2e2', '#ffe6f0', '#dfe4ff'];
    for (let i = 0; i < count; i++) {
      const big = r() < (LITE ? 0.035 : 0.06);
      stars.push({
        x: r() * state.w, y: r() * state.h,
        r: big ? 1.1 + r() * 1.1 : 0.35 + Math.pow(r(), 2.2) * 1.05,
        a: big ? 0.78 + r() * 0.22 : 0.22 + r() * 0.6,
        tw: 0.3 + r() * 1.5, ph: r() * TAU,
        c: tints[(r() * tints.length) | 0], big,
      });
    }
  }

  // ---------- падающие лепестки: медленные и плавные ----------
  const farPetals = [];
  const nearPetals = [];
  const ink = [];
  const strokes = [];
  const pointer = { down: false, id: null, lx: 0, ly: 0, mx: 0, my: 0, step: 0, stroke: null };
  let strokeSeq = 0;

  function placePetal(p, fromTop) {
    const b = state.bounds;
    p.x = rand(b.xMin, b.xMax);
    p.y = fromTop ? b.yMin - rand(10, 160) : rand(b.yMin, b.yMax);
    p.rot = rand(0, TAU);
    p.spin = rand(-0.3, 0.3);
    p.ph = rand(0, TAU);
    p.swayFreq = rand(0.3, 0.62);
    p.swayAmp = rand(16, 38);
    p.vx = rand(-1.4, 1.4);
    p.k = rand(0.4, 1.2);
    p.flipSpeed = rand(0.45, 0.95);
    p.flipPh = rand(0, TAU);
    p.drift = rand(0.7, 1.3);
  }

  function makePetal(far) {
    const p = { far };
    p.vy = far ? rand(4.5, 8) : rand(7, 13);
    p.size = far ? rand(16, 25) : rand(24, 42);
    p.alpha = far ? rand(0.36, 0.58) : rand(0.8, 1);
    p.sprite = petalSprites[(Math.random() * petalSprites.length) | 0];
    p.depth = far ? 0.6 : 1;
    placePetal(p, false);
    return p;
  }

  for (let i = 0; i < (LITE ? 5 : 7); i++) farPetals.push(makePetal(true));
  for (let i = 0; i < (LITE ? 10 : 15); i++) nearPetals.push(makePetal(false));

  function updatePetals(list, dt, t) {
    const b = state.bounds;
    for (const p of list) {
      const phase = t * p.swayFreq + p.ph;
      // медленное «дыхание» ветра и лёгкий общий бриз
      const gust = 0.82 + 0.18 * Math.sin(t * 0.23 + p.ph * 0.5);
      p.y += p.vy * p.depth * p.drift * gust * dt;
      p.x += (Math.sin(phase) * p.swayAmp * 0.42 + Math.sin(t * 0.11 + p.ph * 0.7) * 6 + p.vx) * dt;
      p.rot += (p.spin + Math.sin(phase) * 0.16) * dt;
      if (p.y > b.yMax + 40) placePetal(p, true);
      if (p.x < b.xMin - 50) p.x = b.xMax + 40;
      if (p.x > b.xMax + 50) p.x = b.xMin - 40;
    }
  }

  function drawPetalList(list, t, intro) {
    if (intro <= 0) return;
    for (const p of list) {
      const size = p.size;
      ctx.save();
      ctx.globalAlpha = p.alpha * intro;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      const k = state.reduced ? 1 : 1 + 0.035 * Math.sin(t * 1.05 + p.ph);
      if (!state.reduced) {
        const flip = 0.55 + 0.45 * Math.abs(Math.cos(t * p.flipSpeed + p.flipPh));
        ctx.scale(flip, 1);
      }
      ctx.drawImage(p.sprite, -size * k / 2, -size * k / 2, size * k, size * k);
      ctx.restore();
    }
  }

  // ---------- вспомогательные формы ----------
  function drawStarOn(g, x, y, s, alpha, color, rot) {
    if (alpha <= 0.01) return;
    g.save();
    g.globalAlpha = alpha;
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = color || '#ffffff';
    g.translate(x, y);
    if (rot) g.rotate(rot);
    const L = s * 1.9;
    g.beginPath();
    g.moveTo(0, -L);
    g.quadraticCurveTo(s * 0.16, -s * 0.16, L, 0);
    g.quadraticCurveTo(s * 0.16, s * 0.16, 0, L);
    g.quadraticCurveTo(-s * 0.16, s * 0.16, -L, 0);
    g.quadraticCurveTo(-s * 0.16, -s * 0.16, 0, -L);
    g.fill();
    g.beginPath();
    g.arc(0, 0, s * 0.62, 0, TAU);
    g.fill();
    g.restore();
  }

  function drawStar(x, y, s, alpha, color, rot) {
    drawStarOn(ctx, x, y, s, alpha, color, rot);
  }

  function spacedOn(g, text, cx, y, spacing) {
    const chars = Array.from(text);
    const widths = chars.map((ch) => g.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
    let x = cx - total / 2;
    g.textAlign = 'left';
    for (let i = 0; i < chars.length; i++) {
      g.fillText(chars[i], x, y);
      x += widths[i] + spacing;
    }
    return total;
  }

  // ---------- надпись ----------
  const CAPTION = 'ЭТОТ БУКЕТ';
  const TITLE = 'для Кати';
  const FOOTER = 'с нежностью и теплом';
  const CAP_FONT = '600 20px "Palatino Linotype", "Book Antiqua", Georgia, "Noto Serif", serif';
  const FOOT_FONT = 'italic 27px Georgia, "Palatino Linotype", "Times New Roman", "Noto Serif", serif';

  // Заголовок: на Windows/macOS берём каллиграфическую Gabriola (или аналог),
  // а на Android и других системах — курсивный serif, подогнанный по ширине,
  // чтобы «для Кати» никогда не обрезалось по краям экрана.
  const TITLE_FIT = (function () {
    const probe = document.createElement('canvas').getContext('2d');
    function widthOf(font) {
      probe.font = font;
      return probe.measureText(TITLE).width;
    }
    const scriptStack = '"Gabriola", "Segoe Script", "Snell Roundhand", "Apple Chancery", "Palatino Linotype", Georgia, serif';
    const serifW = widthOf('150px serif');
    const sansW = widthOf('150px sans-serif');
    const scriptW = widthOf('400 150px ' + scriptStack);
    // шрифт есть, только если ширина отличается и от serif, и от sans-serif
    if (Math.abs(scriptW - serifW) > 2 && Math.abs(scriptW - sansW) > 2) {
      return { font: '400 150px ' + scriptStack, size: 150, width: scriptW };
    }
    const italicStack = '"Palatino Linotype", "Book Antiqua", Georgia, "Noto Serif", "Times New Roman", serif';
    const base = 'italic 500 150px ' + italicStack;
    const w150 = widthOf(base);
    const maxW = 468; // поля по краям кадра
    const size = w150 > maxW ? Math.floor(150 * maxW / w150) : 150;
    const font = 'italic 500 ' + size + 'px ' + italicStack;
    return { font, size, width: widthOf(font) };
  })();
  const TITLE_FONT = TITLE_FIT.font;
  // страховка от любых шрифтовых сюрпризов: fillText не даст заголовку стать шире кадра
  const TITLE_MAX_W = 476;
  const TITLE_W = Math.min(TITLE_FIT.width, TITLE_MAX_W);
  const TITLE_BASE = 840 - (150 - TITLE_FIT.size) * 0.22;

  // Надпись один раз рисуется в слои-кэши (свечение и градиенты запекаются),
  // а каждый кадр только выводится с нужной прозрачностью — так намного легче телефону.
  const TX = 2;
  function textLayer(y0, h, draw) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(FRAME.w * TX);
    c.height = Math.ceil(h * TX);
    const g = c.getContext('2d');
    g.scale(TX, TX);
    g.translate(0, -y0);
    draw(g);
    return c;
  }
  const HALO_L = { y: 630, h: 380 };
  const CAP_L = { y: 670, h: 56 };
  const TITLE_L = { y: 686, h: 216 };
  const RULE_L = { y: 858, h: 58 };
  const FOOT_L = { y: 892, h: 68 };

  const haloLayer = textLayer(HALO_L.y, HALO_L.h, (g) => {
    const halo = g.createRadialGradient(288, 824, 10, 288, 824, 230);
    halo.addColorStop(0, 'rgba(255,130,170,0.14)');
    halo.addColorStop(0.55, 'rgba(255,110,156,0.05)');
    halo.addColorStop(1, 'rgba(255,110,156,0)');
    g.fillStyle = halo;
    g.fillRect(28, 650, 520, 340);
  });
  const capLayer = textLayer(CAP_L.y, CAP_L.h, (g) => {
    g.font = CAP_FONT;
    g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(244,218,229,0.86)';
    const w = spacedOn(g, CAPTION, 288, 706, 7);
    drawStarOn(g, 288 - w / 2 - 26, 699, 3.6, 0.85, '#ffd9e6');
    drawStarOn(g, 288 + w / 2 + 26, 699, 3.6, 0.85, '#ffd9e6');
  });
  const titleLayer = textLayer(TITLE_L.y, TITLE_L.h, (g) => {
    g.font = TITLE_FONT;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const y = TITLE_BASE;
    const k = TITLE_FIT.size / 150;
    const grad = g.createLinearGradient(0, y - 108 * k, 0, y + 30 * k);
    grad.addColorStop(0, '#fff5f8');
    grad.addColorStop(0.34, '#ffdce8');
    grad.addColorStop(0.7, '#ffb3cd');
    grad.addColorStop(1, '#e88cae');
    g.fillStyle = grad;
    g.shadowColor = 'rgba(255,110,165,0.6)';
    g.shadowBlur = 26 * TX * k;
    g.fillText(TITLE, 288, y, TITLE_MAX_W);
    g.shadowBlur = 26 * TX * k * 0.45;
    g.shadowColor = 'rgba(255,190,150,0.45)';
    g.fillText(TITLE, 288, y, TITLE_MAX_W);
  });
  const ruleLayer = textLayer(RULE_L.y, RULE_L.h, (g) => {
    const y = 886;
    g.lineWidth = 1.15;
    for (const dir of [-1, 1]) {
      const x0 = 288 + dir * 24;
      const x1 = 288 + dir * 142;
      const gr = g.createLinearGradient(x0, 0, x1, 0);
      gr.addColorStop(0, 'rgba(255,205,222,0.72)');
      gr.addColorStop(1, 'rgba(255,205,222,0)');
      g.strokeStyle = gr;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x1, y);
      g.stroke();
    }
    drawStarOn(g, 288, y, 4.6, 0.95, '#ffe6ef');
  });
  const footLayer = textLayer(FOOT_L.y, FOOT_L.h, (g) => {
    g.font = FOOT_FONT;
    g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(240,210,223,0.9)';
    spacedOn(g, FOOTER, 288, 932, 1.6);
  });

  function drawInscription(t) {
    const it = t / INTRO_SLOW;
    const P = state.reduced ? { cap: 1, title: 1, foot: 1, rule: 1 } : {
      cap: easeOut(seg(it, 2.2, 2.9)),
      title: easeOut(seg(it, 2.4, 3.35)),
      rule: easeOut(seg(it, 2.9, 3.6)),
      foot: easeOut(seg(it, 3.1, 3.8)),
    };
    if (P.title <= 0) return;
    const cx = 288;

    ctx.save();
    ctx.globalAlpha = P.title;
    ctx.drawImage(haloLayer, 0, HALO_L.y, FRAME.w, HALO_L.h);
    ctx.restore();

    if (P.cap > 0) {
      ctx.save();
      ctx.globalAlpha = P.cap;
      ctx.drawImage(capLayer, 0, CAP_L.y + (1 - P.cap) * 12, FRAME.w, CAP_L.h);
      ctx.restore();
    }

    if (P.title > 0) {
      const rise = (1 - P.title) * 22;
      ctx.save();
      ctx.globalAlpha = P.title;
      ctx.drawImage(titleLayer, 0, TITLE_L.y + rise, FRAME.w, TITLE_L.h);
      ctx.restore();

      if (!state.reduced && P.title > 0.85) {
        const left = cx - TITLE_W / 2 - 40;
        const right = cx + TITLE_W / 2 + 40;
        const period = 4.4;
        const pos = ((t + 0.6) % period) / period;
        const bx = lerp(left - 90, right + 90, pos);
        const band = 70;
        const shine = ctx.createLinearGradient(bx - band, 0, bx + band, 0);
        shine.addColorStop(0, 'rgba(255,250,235,0)');
        shine.addColorStop(0.5, 'rgba(255,250,235,0.85)');
        shine.addColorStop(1, 'rgba(255,250,235,0)');
        ctx.save();
        ctx.font = TITLE_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = shine;
        ctx.fillText(TITLE, cx, TITLE_BASE + rise, TITLE_MAX_W);
        ctx.restore();
      }
    }

    if (P.rule > 0) {
      ctx.save();
      ctx.globalAlpha = P.rule;
      ctx.drawImage(ruleLayer, 0, RULE_L.y, FRAME.w, RULE_L.h);
      ctx.restore();
    }

    if (P.foot > 0) {
      ctx.save();
      ctx.globalAlpha = P.foot;
      ctx.drawImage(footLayer, 0, FOOT_L.y + (1 - P.foot) * 10, FRAME.w, FOOT_L.h);
      ctx.restore();
    }
  }

  // ---------- фон: ночное небо (статичная часть в кэше), звёзды ----------
  let bgCanvas = document.createElement('canvas');
  let vigCanvas = document.createElement('canvas');

  function buildBackdropCache() {
    const { w, h, dpr, ox, oy, s } = state;
    const W = Math.max(1, Math.round(w * dpr));
    const H = Math.max(1, Math.round(h * dpr));

    bgCanvas.width = W;
    bgCanvas.height = H;
    const g = bgCanvas.getContext('2d');
    g.scale(dpr, dpr);
    let gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#0c1b35');
    gr.addColorStop(0.38, '#0a162c');
    gr.addColorStop(0.72, '#081120');
    gr.addColorStop(1, '#04070f');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);

    // голубое сияние вокруг луны
    const mx = ox + MOON.x * s;
    const my = oy + MOON.y * s;
    gr = g.createRadialGradient(mx, my, MOON.r * s * 0.5, mx, my, Math.max(w, h) * 0.78);
    gr.addColorStop(0, 'rgba(74,104,176,0.36)');
    gr.addColorStop(0.42, 'rgba(36,58,114,0.17)');
    gr.addColorStop(1, 'rgba(8,12,26,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);

    // тёплый розовый отблеск внизу
    gr = g.createRadialGradient(w * 0.5, h * 0.86, 0, w * 0.5, h * 0.86, Math.max(w, h) * 0.5);
    gr.addColorStop(0, 'rgba(112,56,88,0.24)');
    gr.addColorStop(1, 'rgba(8,12,26,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);

    vigCanvas.width = W;
    vigCanvas.height = H;
    const vg = vigCanvas.getContext('2d');
    vg.scale(dpr, dpr);
    const vgr = vg.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.8);
    vgr.addColorStop(0, 'rgba(0,0,0,0)');
    vgr.addColorStop(1, 'rgba(0,0,0,0.52)');
    vg.fillStyle = vgr;
    vg.fillRect(0, 0, w, h);
  }

  function drawBackdrop(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bgCanvas, 0, 0);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    for (const st of stars) {
      const tw = state.reduced ? 1 : 0.68 + 0.32 * Math.sin(t * st.tw + st.ph);
      ctx.globalAlpha = st.a * tw;
      ctx.fillStyle = st.c;
      if (st.big) {
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = st.a * tw * 0.16;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r * 3.2, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = st.a * tw * 0.5;
        ctx.fillRect(st.x - st.r * 4.2, st.y - 0.45, st.r * 8.4, 0.9);
        ctx.fillRect(st.x - 0.45, st.y - st.r * 4.2, 0.9, st.r * 8.4);
      } else {
        ctx.fillRect(st.x - st.r, st.y - st.r, st.r * 2, st.r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawVignette() {
    ctx.drawImage(vigCanvas, 0, 0, state.w, state.h);
  }

  // ---------- луна и ветки (в логических координатах кадра) ----------
  function drawSkyLayers(t) {
    const it = t / INTRO_SLOW;
    const moonIn = state.reduced ? 1 : easeOut(seg(it, 0.1, 1.15));
    const brIn = state.reduced ? 1 : easeOut(seg(it, 0.35, 1.5));

    if (moonIn > 0) {
      const pulse = state.reduced ? 1 : 0.9 + 0.1 * Math.sin(t * 0.6);
      ctx.save();
      ctx.globalAlpha = Math.min(1, moonIn * pulse);
      ctx.drawImage(glowCanvas, MOON.x - GLOW_G, MOON.y - GLOW_G, GLOW_G * 2, GLOW_G * 2);
      ctx.globalAlpha = moonIn;
      ctx.drawImage(moonCanvas, MOON.x - moonR, MOON.y - moonR, moonR * 2, moonR * 2);
      ctx.restore();
    }

    if (brIn > 0) {
      ctx.save();
      ctx.globalAlpha = 0.95 * brIn;
      ctx.drawImage(branchCanvas, 0, 0, FRAME.w, FRAME.h);
      ctx.restore();
    }
  }

  // ---------- букет кристаллизуется тайлами вслед за «бусинами света» ----------
  function drawMosaic(t) {
    ctx.save();
    const it = t / INTRO_SLOW;
    if (it < REV.t0 - 0.1 && !state.reduced && (tileIdx < tiles.length || popping.length)) {
      ctx.restore();
      return;
    }
    ctx.translate(BQ.dx, BQ.dy);
    ctx.scale(BQ.scale, BQ.scale);
    if (state.reduced || (tileIdx >= tiles.length && popping.length === 0)) {
      ctx.drawImage(art.canvas, 0, 0, art.logicalW, art.logicalH);
      ctx.restore();
      return;
    }

    while (tileIdx < tiles.length && tiles[tileIdx].t <= it) {
      const p = tiles[tileIdx++];
      p.started = it;
      popping.push(p);
    }

    // уже проявившиеся тайлы
    ctx.drawImage(revealCv, 0, 0, revealCv.width, revealCv.height, 0, 0, art.logicalW, art.logicalH);

    // тайлы, которые проявляются прямо сейчас
    for (let i = popping.length - 1; i >= 0; i--) {
      const p = popping[i];
      const a = clamp((it - p.started) / REV.fade, 0, 1);
      if (a >= 1) {
        rctx.drawImage(art.canvas, p.sx, p.sy, p.sw, p.sh, p.sx, p.sy, p.sw, p.sh);
        popping.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = a * a * (3 - 2 * a);
      ctx.drawImage(art.canvas, p.sx, p.sy, p.sw, p.sh, p.lx, p.ly, p.lw, p.lh);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ---------- «бусины света», слетающиеся в букет ----------
  const tmpA = { x: 0, y: 0 };
  const tmpB = { x: 0, y: 0 };

  function flyPos(p, u, out) {
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const dx = p.tx - p.sx;
    const dy = p.ty - p.sy;
    const L = Math.hypot(dx, dy) || 1;
    const arc = Math.sin(Math.PI * e) * p.curl * 58;
    out.x = p.sx + dx * e + (-dy / L) * arc;
    out.y = p.sy + dy * e + (dx / L) * arc;
  }

  function drawFlight(t) {
    const it = t / INTRO_SLOW;
    if (state.reduced || it < FLY.start || it > FLY.end + 0.45) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < fly.length; i++) {
      const p = fly[i];
      const u = (it - p.t0) / p.dur;
      if (u <= 0) continue;
      if (u >= 1) {
        const k = ((u - 1) * p.dur) / 0.2;
        if (k < 1) drawStar(p.tx, p.ty, p.size * 1.15, (1 - k) * 0.55, p.col);
        continue;
      }
      flyPos(p, u, tmpA);
      const hx = tmpA.x, hy = tmpA.y;
      let px = hx, py = hy;
      const tail = 0.034;
      const segs = LITE ? 2 : 3;
      for (let sIdx = 0; sIdx < segs; sIdx++) {
        const uu = Math.max(0, u - tail * (sIdx + 1));
        flyPos(p, uu, tmpB);
        ctx.strokeStyle = p.col;
        ctx.globalAlpha = (1 - sIdx / segs) * 0.42;
        ctx.lineWidth = p.size * (0.92 - sIdx * 0.28);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(tmpB.x, tmpB.y);
        ctx.stroke();
        px = tmpB.x;
        py = tmpB.y;
      }
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(hx, hy, p.size * 0.95, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#fff4f8';
      ctx.beginPath();
      ctx.arc(hx, hy, p.size * 0.45, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSparkles(t) {
    const sp = art.sparkles;
    const intro = state.reduced ? 1 : seg(t / INTRO_SLOW, 1.85, 2.75);
    if (intro <= 0) return;
    for (let i = 0; i < sp.length; i++) {
      const s = sp[i];
      const pulse = state.reduced ? 0.5 : Math.pow(Math.max(0, Math.sin(t * s.sp + s.ph)), 6);
      const a = (0.06 + 0.94 * pulse) * intro;
      if (a < 0.03) continue;
      drawStar(s.x * BQ.scale + BQ.dx, s.y * BQ.scale + BQ.dy, s.s * BQ.scale, a, s.c, 0);
    }
  }

  // ---------- рисунок мышкой: толстая светящаяся нить, лепестки и искры ----------
  const RIB_COLORS = ['255,176,208', '214,196,255', '255,236,214'];
  const RIB_CORE = ['255,236,244', '238,232,255', '255,247,235'];
  const SPARK_COLORS = ['#ffe3ee', '#ffd0e2', '#d9ccff', '#fff1dd'];
  const STROKE_LIFE = 2.34; // сколько тает нарисованная линия после отпускания (1.3× от 1.8 с)

  function addStrokePoint(x, y) {
    const st = pointer.stroke;
    if (!st) return;
    const pts = st.pts;
    const last = pts[pts.length - 1];
    if (Math.hypot(x - last.x, y - last.y) < 2) return;
    pts.push({ x, y });
    if (pts.length > 360) pts.shift();
  }

  function dropInk(x, y, tap) {
    const step = pointer.step;
    if (tap || step % 2 === 0) {
      const n = tap ? 2 : 1;
      for (let i = 0; i < n; i++) {
        ink.push({
          type: 'petal', x: x + rand(-5, 5), y: y + rand(-5, 5),
          vx: rand(-9, 9), vy: rand(-13, 5), rot: rand(0, TAU), spin: rand(-0.8, 0.8),
          size: rand(13, 21), life: 4.7, max: 4.7, ph: rand(0, TAU),
          sprite: petalSprites[(Math.random() * petalSprites.length) | 0],
        });
      }
    }
    const n = tap ? 6 : (step % 2 === 0 ? 2 : 1);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const r0 = tap ? rand(0, 15) : rand(0, 7);
      const life = tap ? rand(1.17, 2.34) : rand(1.82, 3.12);
      ink.push({
        type: 'spark', x: x + Math.cos(a) * r0, y: y + Math.sin(a) * r0,
        vx: rand(-6, 6), vy: rand(-6, 4), size: rand(1.6, 3.4),
        life, max: 3.12, ph: rand(0, TAU), tw: rand(1.5, 3.5),
        col: SPARK_COLORS[(Math.random() * SPARK_COLORS.length) | 0],
      });
    }
    if (ink.length > 760) ink.splice(0, ink.length - 760);
  }

  function updateInk(dt, t) {
    for (let i = ink.length - 1; i >= 0; i--) {
      const p = ink[i];
      p.life -= dt;
      if (p.life <= 0) { ink.splice(i, 1); continue; }
      if (p.type === 'petal') {
        p.vy += 9 * dt;
        p.vx *= 1 - 0.25 * dt;
        p.vy *= 1 - 0.15 * dt;
        p.x += (p.vx + Math.sin(t * 1.1 + p.ph) * 5) * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        p.spin *= 1 - 0.2 * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 0.6 * dt;
        p.vy *= 1 - 0.6 * dt;
      }
    }
    for (let i = strokes.length - 1; i >= 0; i--) {
      const st = strokes[i];
      if (st.endT != null && t - st.endT > STROKE_LIFE) strokes.splice(i, 1);
    }
  }

  function strokePath(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      ctx.lineTo(pts[1].x, pts[1].y);
      return;
    }
    // сглаженная кривая через середины отрезков — без изломов
    for (let j = 1; j < pts.length - 1; j++) {
      const xc = (pts[j].x + pts[j + 1].x) / 2;
      const yc = (pts[j].y + pts[j + 1].y) / 2;
      ctx.quadraticCurveTo(pts[j].x, pts[j].y, xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  function drawInk(t) {
    if (strokes.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < strokes.length; i++) {
        const st = strokes[i];
        const pts = st.pts;
        const fade = st.endT == null ? 0 : clamp((t - st.endT) / STROKE_LIFE, 0, 1);
        const alpha = 1 - fade * fade * (3 - 2 * fade);
        if (alpha <= 0.01) continue;
        const c = RIB_COLORS[st.c];
        if (pts.length === 1) {
          ctx.fillStyle = 'rgb(' + c + ')';
          ctx.globalAlpha = alpha * 0.14;
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, 7, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = alpha * 0.32;
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, 4, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#fff0f5';
          ctx.globalAlpha = alpha * 0.8;
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, 2, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 1;
          continue;
        }
        // мягкое сияние → полупрозрачное тело → яркая сердцевина
        strokePath(pts);
        ctx.strokeStyle = 'rgb(' + c + ')';
        ctx.globalAlpha = alpha * 0.11;
        ctx.lineWidth = 18;
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.25;
        ctx.lineWidth = 10.5;
        ctx.stroke();
        ctx.strokeStyle = 'rgb(' + RIB_CORE[st.c] + ')';
        ctx.globalAlpha = alpha * 0.78;
        ctx.lineWidth = 4.8;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
    for (let i = 0; i < ink.length; i++) {
      const p = ink[i];
      const k = clamp(p.life / Math.min(1.0, p.max), 0, 1);
      if (p.type === 'petal') {
        ctx.save();
        ctx.globalAlpha = 0.92 * k;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (!state.reduced) ctx.scale(0.5 + 0.5 * Math.abs(Math.cos(t * 0.8 + p.ph)), 1);
        ctx.drawImage(p.sprite, -p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      } else {
        const tw = state.reduced ? 0.75 : 0.55 + 0.45 * Math.sin(t * p.tw + p.ph);
        drawStar(p.x, p.y, p.size, Math.max(0, k * tw), p.col);
      }
    }
  }

  // ---------- ввод ----------
  // Активен только один палец/курсор. Второй палец (щипок) аккуратно завершает
  // текущий штрих, чтобы линия не металась между пальцами.
  const activePointers = new Set();

  function endStroke() {
    if (!pointer.down) return;
    pointer.down = false;
    pointer.id = null;
    if (pointer.stroke) {
      if (pointer.stroke.endT == null) {
        pointer.stroke.endT = (performance.now() - start) / 1000;
      }
      pointer.stroke = null;
    }
  }

  function onPointerMove(e) {
    if (!pointer.down || e.pointerId !== pointer.id) return;
    const tx = (e.clientX - state.ox) / state.s;
    const ty = (e.clientY - state.oy) / state.s;
    // лёгкое сглаживание дрожания курсора
    pointer.mx += (tx - pointer.mx) * 0.7;
    pointer.my += (ty - pointer.my) * 0.7;
    let dx = pointer.mx - pointer.lx;
    let dy = pointer.my - pointer.ly;
    let dist = Math.hypot(dx, dy);
    const STEP = 10;
    let guard = 0;
    while (dist > STEP && guard++ < 48) {
      const k = STEP / dist;
      pointer.lx += dx * k;
      pointer.ly += dy * k;
      pointer.step++;
      dropInk(pointer.lx, pointer.ly, false);
      addStrokePoint(pointer.lx, pointer.ly);
      dx = pointer.mx - pointer.lx;
      dy = pointer.my - pointer.ly;
      dist = Math.hypot(dx, dy);
    }
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button > 0) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    activePointers.add(e.pointerId);
    if (activePointers.size > 1) {
      // начался щипок / второй палец — завершаем штрих без скачка линии
      endStroke();
      return;
    }
    if (pointer.down) return;
    const lx = (e.clientX - state.ox) / state.s;
    const ly = (e.clientY - state.oy) / state.s;
    pointer.down = true;
    pointer.id = e.pointerId;
    pointer.lx = lx;
    pointer.ly = ly;
    pointer.mx = lx;
    pointer.my = ly;
    pointer.step = 0;
    const st = { pts: [{ x: lx, y: ly }], c: strokeSeq++ % 3, endT: null };
    strokes.push(st);
    if (strokes.length > 14) strokes.shift();
    pointer.stroke = st;
    dropInk(lx, ly, true);
  }

  function onPointerUp(e) {
    if (e && e.pointerId != null) activePointers.delete(e.pointerId);
    if (pointer.down && (!e || e.pointerId == null || e.pointerId === pointer.id)) endStroke();
  }

  function onPointerLost() {
    activePointers.clear();
    endStroke();
  }

  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, LITE ? 1.5 : 2);
    const maxPx = LITE ? 1.4e6 : 4.2e6;
    if (w * h * dpr * dpr > maxPx) dpr = Math.sqrt(maxPx / (w * h));
    state.w = w; state.h = h; state.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    state.s = Math.min(w / FRAME.w, h / FRAME.h);
    state.ox = (w - FRAME.w * state.s) / 2;
    state.oy = (h - FRAME.h * state.s) / 2;
    const b = state.bounds;
    b.xMin = -state.ox / state.s - 40;
    b.xMax = FRAME.w + state.ox / state.s + 40;
    b.yMin = -state.oy / state.s - 40;
    b.yMax = FRAME.h + state.oy / state.s + 70;
    makeStars();
    buildBackdropCache();
  }

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });
  window.addEventListener('blur', onPointerLost);
  window.addEventListener('pointerleave', onPointerLost, { passive: true });

  // ---------- главный цикл ----------
  const start = performance.now();
  let last = start;

  function frame(now) {
    const t = (now - start) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;

    if (!state.reduced) {
      updatePetals(farPetals, dt, t);
      updatePetals(nearPetals, dt, t);
    }
    updateInk(dt, t);

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    drawBackdrop(t);

    ctx.save();
    ctx.translate(state.ox, state.oy);
    ctx.scale(state.s, state.s);

    drawSkyLayers(t);
    const petalIn = state.reduced ? 1 : seg(t / INTRO_SLOW, 1.7, 2.9);
    drawPetalList(farPetals, t, petalIn);
    drawMosaic(t);
    drawFlight(t);
    drawSparkles(t);
    drawPetalList(nearPetals, t, petalIn);
    drawInk(t);
    drawInscription(t);

    ctx.restore();
    drawVignette();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  // для отладки/тестов
  window.__scene = { art, state, petalSprites, ink, strokes, pointer, fly, farPetals, nearPetals, moonCanvas, branchCanvas, LITE, activePointers, titleFit: { size: TITLE_FIT.size, width: TITLE_FIT.width, font: TITLE_FONT, maxW: TITLE_MAX_W } };
})();
