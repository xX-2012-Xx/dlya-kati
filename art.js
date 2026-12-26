'use strict';

// Гладкая «исходная» графика для сцены:
//   • подробная луна (рисуется в кэш и остаётся гладкой),
//   • декоративные ветки сакуры на фоне (тоже гладкие),
//   • букет сакуры — его mosaic.js превращает в мозаику из стразов,
//   • чистые спрайты летящих лепестков.
// Координаты — в логическом кадре 576×1024 (портрет).
window.Art = (function () {
  const TAU = Math.PI * 2;
  const FRAME = { w: 576, h: 1024 };
  const MOON = { x: 282, y: 172, r: 143 };

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, k) => Math.round(a + (b - a) * k);
  const rgb = (c, a) => a == null
    ? 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'
    : 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';

  // Палитры венчиков: классическая сакура, тёплая персиковая, приглушённая холодная.
  const PALETTES = [
    {
      deep: '#8a2f4b', midDeep: '#bd5e7c', mid: '#de8ea6', light: '#f4c6d5', tip: '#fff0f5',
      edge: 'rgba(255,246,249,0.6)', vein: 'rgba(140,46,82,0.26)', sheen: 'rgba(255,247,250,0.4)',
      halo: 'rgba(255,226,238,0.34)',
      heartCore: '#4d0f26', heartMid: 'rgba(104,28,54,0.8)', heartOuter: 'rgba(122,38,64,0)',
      stamen: '#ffe8ee', stamenLine: 'rgba(255,226,235,0.62)',
    },
    {
      deep: '#963344', midDeep: '#cc6c79', mid: '#e99da4', light: '#fad4d2', tip: '#fff1ec',
      edge: 'rgba(255,247,244,0.6)', vein: 'rgba(150,54,66,0.26)', sheen: 'rgba(255,248,242,0.4)',
      halo: 'rgba(255,232,232,0.32)',
      heartCore: '#57121f', heartMid: 'rgba(114,34,44,0.8)', heartOuter: 'rgba(128,46,52,0)',
      stamen: '#fff0e6', stamenLine: 'rgba(255,232,216,0.62)',
    },
    {
      deep: '#6e2c4c', midDeep: '#9e5478', mid: '#c37f9e', light: '#e6bad0', tip: '#f8e4ef',
      edge: 'rgba(250,238,248,0.5)', vein: 'rgba(110,40,80,0.28)', sheen: 'rgba(250,240,250,0.3)',
      halo: 'rgba(232,208,242,0.28)',
      heartCore: '#43102a', heartMid: 'rgba(84,24,48,0.8)', heartOuter: 'rgba(100,34,62,0)',
      stamen: '#f6dfe9', stamenLine: 'rgba(240,214,232,0.58)',
    },
  ];

  // ---------- ветви ----------
  function catmull(pts, steps) {
    const P = [pts[0]].concat(pts, [pts[pts.length - 1]]);
    const out = [];
    for (let i = 1; i < P.length - 2; i++) {
      const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        out.push({
          x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
        });
      }
    }
    const last = pts[pts.length - 1];
    out.push({ x: last.x, y: last.y });
    return out;
  }

  // Коричневая ветка с объёмом: pts — массив [x, y] или {x, y}.
  function drawBranch(g, pts, w0, w1) {
    const line = catmull(pts.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : p)), 12);
    const n = line.length;
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let i = 0; i < n - 1; i++) {
      const t = i / (n - 1);
      const w = w0 + (w1 - w0) * Math.pow(t, 0.85);
      g.beginPath();
      g.moveTo(line[i].x, line[i].y);
      g.lineTo(line[i + 1].x, line[i + 1].y);
      g.lineWidth = w;
      g.strokeStyle = rgb([mix(62, 108, t), mix(42, 76, t), mix(32, 56, t)]);
      g.stroke();
    }
    for (let i = 0; i < n - 1; i++) {
      const t = i / (n - 1);
      const w = w0 + (w1 - w0) * Math.pow(t, 0.85);
      g.beginPath();
      g.moveTo(line[i].x - w * 0.1, line[i].y - w * 0.16);
      g.lineTo(line[i + 1].x - w * 0.1, line[i + 1].y - w * 0.16);
      g.lineWidth = w * 0.56;
      g.strokeStyle = rgb([mix(102, 156, t), mix(70, 118, t), mix(54, 92, t)]);
      g.stroke();
    }
    for (let i = 0; i < n - 1; i++) {
      const t = i / (n - 1);
      const w = w0 + (w1 - w0) * Math.pow(t, 0.85);
      if (w < 2.4) continue;
      g.beginPath();
      g.moveTo(line[i].x - w * 0.2, line[i].y - w * 0.28);
      g.lineTo(line[i + 1].x - w * 0.2, line[i + 1].y - w * 0.28);
      g.lineWidth = Math.max(1.2, w * 0.2);
      g.strokeStyle = rgb([mix(160, 232, t), mix(118, 190, t), mix(94, 156, t)], 0.8);
      g.stroke();
    }
    g.restore();
  }

  // Лист: база в (0,0), кончик в (L,0).
  function drawLeaf(g, lf) {
    g.save();
    g.translate(lf.x, lf.y);
    g.rotate(lf.ang);
    const L = lf.len;
    const W = lf.wid;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(L * 0.28, -W * 0.66, L * 0.7, -W * 0.32);
    g.quadraticCurveTo(L * 0.92, -W * 0.1, L, 0);
    g.quadraticCurveTo(L * 0.92, W * 0.1, L * 0.7, W * 0.32);
    g.quadraticCurveTo(L * 0.28, W * 0.66, 0, 0);
    g.closePath();
    const gr = g.createLinearGradient(0, 0, L, 0);
    gr.addColorStop(0, '#5c5832');
    gr.addColorStop(0.45, '#80834c');
    gr.addColorStop(1, '#a6ad72');
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(214,204,152,0.42)';
    g.stroke();
    g.beginPath();
    g.moveTo(2, 0);
    g.lineTo(L * 0.94, 0);
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(228,216,162,0.58)';
    g.stroke();
    g.lineWidth = 0.8;
    g.strokeStyle = 'rgba(58,62,34,0.45)';
    for (const k of [0.24, 0.44, 0.64]) {
      g.beginPath();
      g.moveTo(L * k, 0);
      g.lineTo(L * (k + 0.14), -W * 0.3);
      g.moveTo(L * k, 0);
      g.lineTo(L * (k + 0.14), W * 0.3);
      g.stroke();
    }
    g.restore();
  }

  // Бутон: основание в (0,0), кончик смотрит вдоль +X.
  function drawBud(g, b) {
    g.save();
    g.translate(b.x, b.y);
    g.rotate(b.ang);
    const L = b.size;
    const W = b.size * 0.62;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(L * 0.28, -W * 0.78, L * 0.86, -W * 0.52, L, 0);
    g.bezierCurveTo(L * 0.86, W * 0.52, L * 0.28, W * 0.78, 0, 0);
    g.closePath();
    const gr = g.createLinearGradient(0, 0, L, 0);
    gr.addColorStop(0, '#8a304e');
    gr.addColorStop(0.5, '#d17a96');
    gr.addColorStop(1, '#f7c5d5');
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(255,240,246,0.42)';
    g.stroke();
    g.fillStyle = '#7a4a48';
    g.beginPath();
    g.ellipse(L * 0.06, -W * 0.3, L * 0.22, W * 0.2, -0.55, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(L * 0.06, W * 0.3, L * 0.22, W * 0.2, 0.55, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(-L * 0.07, 0, L * 0.22, W * 0.26, 0, 0, TAU);
    g.fill();
    g.restore();
  }

  // ---------- цветок сакуры (гладкий) ----------
  function petalPath(g, R) {
    const w = R * 0.43;
    g.beginPath();
    g.moveTo(R * 0.03, 0);
    g.bezierCurveTo(R * 0.1, -w * 0.82, R * 0.52, -w * 1.16, R * 0.985, -w * 0.46);
    g.quadraticCurveTo(R * 0.8, -w * 0.02, R * 0.985, w * 0.46);
    g.bezierCurveTo(R * 0.52, w * 1.16, R * 0.1, w * 0.82, R * 0.03, 0);
    g.closePath();
  }

  function drawFlower(g, f, rand) {
    const pal = PALETTES[f.pal];
    const R = f.r;
    g.save();
    g.translate(f.x, f.y);
    g.rotate(f.rot);

    const halo = g.createRadialGradient(0, 0, R * 0.66, 0, 0, R * 1.14);
    halo.addColorStop(0, 'rgba(255,236,244,0)');
    halo.addColorStop(0.58, pal.halo);
    halo.addColorStop(1, 'rgba(255,236,244,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(0, 0, R * 1.14, 0, TAU);
    g.fill();

    g.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const tilt = (rand() - 0.5) * 0.2;
      const rr = R * (0.95 + rand() * 0.1);
      g.save();
      g.rotate(i * TAU / 5 + tilt);
      petalPath(g, rr);
      const grad = g.createLinearGradient(rr * 0.02, 0, rr, 0);
      grad.addColorStop(0, pal.deep);
      grad.addColorStop(0.2, pal.midDeep);
      grad.addColorStop(0.5, pal.mid);
      grad.addColorStop(0.78, pal.light);
      grad.addColorStop(1, pal.tip);
      g.fillStyle = grad;
      g.fill();
      g.lineWidth = Math.max(1, rr * 0.028);
      g.strokeStyle = pal.edge;
      g.stroke();

      const w = rr * 0.43;
      for (let k = -1; k <= 1; k++) {
        g.beginPath();
        g.moveTo(rr * 0.1, 0);
        g.quadraticCurveTo(rr * 0.42, w * k * 0.42, rr * 0.8, w * k * 0.92);
        g.lineWidth = Math.max(0.8, rr * 0.016);
        g.strokeStyle = pal.vein;
        g.stroke();
      }
      g.beginPath();
      g.moveTo(rr * 0.3, -w * 0.42);
      g.quadraticCurveTo(rr * 0.55, -w * 0.66, rr * 0.8, -w * 0.46);
      g.lineWidth = Math.max(1.1, rr * 0.055);
      g.strokeStyle = pal.sheen;
      g.stroke();
      g.restore();
    }

    const heart = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.34);
    heart.addColorStop(0, pal.heartCore);
    heart.addColorStop(0.35, pal.heartMid);
    heart.addColorStop(1, pal.heartOuter);
    g.fillStyle = heart;
    g.beginPath();
    g.arc(0, 0, R * 0.34, 0, TAU);
    g.fill();

    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n + rand() * 0.3;
      const len = R * (0.12 + rand() * 0.055);
      const x1 = Math.cos(a) * len;
      const y1 = Math.sin(a) * len;
      g.beginPath();
      g.moveTo(Math.cos(a) * R * 0.05, Math.sin(a) * R * 0.05);
      g.lineTo(x1, y1);
      g.lineWidth = Math.max(0.8, R * 0.013);
      g.strokeStyle = pal.stamenLine;
      g.stroke();
      g.beginPath();
      g.arc(x1, y1, Math.max(1, R * 0.023), 0, TAU);
      g.fillStyle = pal.stamen;
      g.fill();
    }
    g.beginPath();
    g.arc(0, 0, Math.max(1.4, R * 0.054), 0, TAU);
    g.fillStyle = pal.heartCore;
    g.fill();
    g.restore();
  }

  // ---------- чистый спрайт летящего лепестка (128×128, без мозаики) ----------
  function drawFallingPetal(g, pal, variant) {
    const len = 92 + (variant % 3) * 3;
    const wid = 54 + (variant % 2) * 5;
    const bx = 64;
    const by = 113;
    g.save();
    g.translate(bx, by);

    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-wid * 0.56, -len * 0.17, -wid * 0.63, -len * 0.6, -wid * 0.33, -len * 0.86);
    g.quadraticCurveTo(-wid * 0.15, -len * 0.975, 0, -len * 0.895);
    g.quadraticCurveTo(wid * 0.15, -len * 0.975, wid * 0.33, -len * 0.86);
    g.bezierCurveTo(wid * 0.63, -len * 0.6, wid * 0.56, -len * 0.17, 0, 0);
    g.closePath();

    const gr = g.createLinearGradient(0, 0, 0, -len);
    gr.addColorStop(0, pal.deep);
    gr.addColorStop(0.16, pal.midDeep);
    gr.addColorStop(0.42, pal.mid);
    gr.addColorStop(0.72, pal.light);
    gr.addColorStop(1, pal.tip);
    g.fillStyle = gr;
    g.fill();

    g.save();
    g.clip();
    const sh = g.createRadialGradient(0, -len * 0.04, 2, 0, -len * 0.04, len * 0.5);
    sh.addColorStop(0, 'rgba(108,24,56,0.42)');
    sh.addColorStop(0.55, 'rgba(120,30,64,0.16)');
    sh.addColorStop(1, 'rgba(120,30,64,0)');
    g.fillStyle = sh;
    g.fillRect(-wid, -len, wid * 2, len + 6);

    g.lineCap = 'round';
    g.strokeStyle = pal.vein;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, -len * 0.05);
    g.lineTo(0, -len * 0.7);
    g.stroke();
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(0, -len * 0.08);
    g.quadraticCurveTo(-wid * 0.22, -len * 0.32, -wid * 0.3, -len * 0.7);
    g.moveTo(0, -len * 0.08);
    g.quadraticCurveTo(wid * 0.22, -len * 0.32, wid * 0.3, -len * 0.7);
    g.stroke();
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(0, -len * 0.1);
    g.quadraticCurveTo(-wid * 0.34, -len * 0.28, -wid * 0.44, -len * 0.52);
    g.moveTo(0, -len * 0.1);
    g.quadraticCurveTo(wid * 0.34, -len * 0.28, wid * 0.44, -len * 0.52);
    g.stroke();

    g.strokeStyle = 'rgba(255,252,253,0.5)';
    g.lineWidth = 4.2;
    g.beginPath();
    g.moveTo(-wid * 0.3, -len * 0.44);
    g.quadraticCurveTo(-wid * 0.38, -len * 0.64, -wid * 0.24, -len * 0.82);
    g.stroke();
    g.restore();

    g.lineWidth = 2;
    g.strokeStyle = pal.edge;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-wid * 0.56, -len * 0.17, -wid * 0.63, -len * 0.6, -wid * 0.33, -len * 0.86);
    g.quadraticCurveTo(-wid * 0.15, -len * 0.975, 0, -len * 0.895);
    g.quadraticCurveTo(wid * 0.15, -len * 0.975, wid * 0.33, -len * 0.86);
    g.bezierCurveTo(wid * 0.63, -len * 0.6, wid * 0.56, -len * 0.17, 0, 0);
    g.closePath();
    g.stroke();
    g.restore();
  }

  // ---------- декоративные ветки сакуры на фоне ----------
  // Ветка входит слева из-за края экрана и тянется вверх-вправо.
  const BACK_BRANCHES = [
    { pts: [[-24, 412], [20, 394], [58, 366], [94, 336], [126, 304], [154, 270], [180, 234], [206, 196], [228, 158], [246, 120], [258, 86]], w0: 9.5, w1: 2.4 },
    { pts: [[94, 336], [86, 368], [74, 396], [58, 420]], w0: 3.8, w1: 1.9 },
    { pts: [[180, 234], [202, 246], [224, 250], [246, 246]], w0: 3.4, w1: 1.8 },
    { pts: [[228, 158], [250, 144], [272, 132], [292, 114]], w0: 3.2, w1: 1.7 },
    { pts: [[58, 366], [42, 342], [24, 324], [6, 314]], w0: 3.2, w1: 1.7 },
  ];

  // Мелкие цветы, собранные в кучки-соцветия.
  const BACK_FLOWERS = [
    // кучка у левого края
    { x: 36, y: 344, r: 14, rot: 0.4, pal: 2 },
    { x: 58, y: 336, r: 19, rot: 1.6, pal: 2 },
    { x: 74, y: 350, r: 16, rot: 2.5, pal: 0 },
    { x: 56, y: 362, r: 18, rot: 0.9, pal: 0 },
    { x: 38, y: 364, r: 13, rot: 2.0, pal: 1 },
    { x: 68, y: 372, r: 12, rot: 2.9, pal: 2 },

    // кучка на изгибе
    { x: 104, y: 292, r: 14, rot: 1.1, pal: 2 },
    { x: 123, y: 283, r: 18, rot: 2.2, pal: 2 },
    { x: 141, y: 296, r: 16, rot: 0.5, pal: 0 },
    { x: 126, y: 308, r: 17, rot: 1.8, pal: 1 },
    { x: 110, y: 310, r: 12, rot: 2.6, pal: 0 },
    { x: 142, y: 312, r: 11, rot: 0.2, pal: 2 },

    // кучка у луны
    { x: 178, y: 200, r: 14, rot: 2.4, pal: 2 },
    { x: 199, y: 190, r: 19, rot: 0.7, pal: 2 },
    { x: 216, y: 205, r: 17, rot: 1.9, pal: 0 },
    { x: 199, y: 220, r: 16, rot: 2.8, pal: 0 },
    { x: 180, y: 220, r: 13, rot: 1.2, pal: 1 },
    { x: 218, y: 224, r: 12, rot: 0.3, pal: 1 },

    // верхняя кучка
    { x: 236, y: 94, r: 14, rot: 0.6, pal: 2 },
    { x: 255, y: 86, r: 18, rot: 1.8, pal: 2 },
    { x: 272, y: 100, r: 16, rot: 2.6, pal: 0 },
    { x: 255, y: 112, r: 16, rot: 0.9, pal: 1 },
    { x: 238, y: 112, r: 12, rot: 2.1, pal: 0 },
    { x: 286, y: 110, r: 13, rot: 1.4, pal: 2 },

    // нижняя кучка на отростке
    { x: 52, y: 398, r: 13, rot: 0.8, pal: 2 },
    { x: 69, y: 394, r: 16, rot: 2.0, pal: 2 },
    { x: 80, y: 410, r: 14, rot: 2.8, pal: 0 },
    { x: 62, y: 419, r: 13, rot: 1.1, pal: 1 },
    { x: 46, y: 414, r: 11, rot: 0.3, pal: 2 },

    // маленькая кучка на боковой веточке
    { x: 222, y: 236, r: 11, rot: 1.5, pal: 2 },
    { x: 238, y: 240, r: 14, rot: 0.4, pal: 2 },
    { x: 250, y: 246, r: 12, rot: 2.3, pal: 0 },
    { x: 232, y: 252, r: 11, rot: 1.0, pal: 1 },

    // у самого левого края
    { x: 10, y: 298, r: 14, rot: 2.7, pal: 2 },
    { x: 26, y: 308, r: 13, rot: 0.6, pal: 0 },
    { x: 14, y: 318, r: 11, rot: 1.7, pal: 1 },
  ];

  const BACK_BUDS = [
    { x: 300, y: 108, ang: -0.6, size: 9 },
    { x: 52, y: 432, ang: 1.0, size: 9 },
    { x: 2, y: 304, ang: -2.4, size: 9 },
    { x: 262, y: 78, ang: -1.2, size: 9 },
    { x: 240, y: 256, ang: 1.2, size: 8 },
    { x: 86, y: 388, ang: 0.6, size: 8 },
  ];

  const BACK_LEAVES = [
    { x: 88, y: 350, ang: 1.6, len: 15, wid: 6 },
    { x: 168, y: 250, ang: -0.9, len: 14, wid: 6 },
    { x: 214, y: 178, ang: 0.5, len: 14, wid: 6 },
    { x: 112, y: 318, ang: 2.2, len: 13, wid: 5.5 },
    { x: 240, y: 128, ang: 1.5, len: 12, wid: 5 },
    { x: 48, y: 378, ang: 2.0, len: 13, wid: 5.5 },
    { x: 202, y: 252, ang: 1.1, len: 12, wid: 5 },
  ];

  function drawBackBranches(g) {
    const rand = rng(909);
    g.save();
    for (const b of BACK_BRANCHES) drawBranch(g, b.pts, b.w0, b.w1);
    for (const lf of BACK_LEAVES) drawLeaf(g, lf);
    for (const b of BACK_BUDS) drawBud(g, b);
    for (const f of BACK_FLOWERS) drawFlower(g, f, rand);
    g.restore();
  }

  // ---------- букет (сдвинут вниз на 55 px, без банта) ----------
  const KNOT = { x: 333, y: 476 };

  // Цветы перечислены от задних к передним.
  const FLOWERS = [
    { x: 200, y: 173, r: 38, rot: 0.6, pal: 2 },
    { x: 252, y: 143, r: 42, rot: 1.5, pal: 2 },
    { x: 316, y: 137, r: 44, rot: 0.3, pal: 2 },
    { x: 376, y: 147, r: 42, rot: 2.2, pal: 2 },
    { x: 426, y: 183, r: 38, rot: 1.0, pal: 2 },
    { x: 164, y: 223, r: 38, rot: 2.5, pal: 2 },
    { x: 146, y: 287, r: 38, rot: 0.9, pal: 2 },
    { x: 452, y: 247, r: 36, rot: 1.8, pal: 2 },
    { x: 438, y: 313, r: 36, rot: 0.4, pal: 2 },
    { x: 174, y: 355, r: 34, rot: 1.4, pal: 2 },
    { x: 226, y: 373, r: 34, rot: 2.6, pal: 2 },
    { x: 396, y: 357, r: 36, rot: 0.8, pal: 2 },

    { x: 216, y: 205, r: 48, rot: 0.2, pal: 0 },
    { x: 274, y: 177, r: 52, rot: 1.2, pal: 0 },
    { x: 340, y: 175, r: 50, rot: 2.3, pal: 1 },
    { x: 392, y: 207, r: 48, rot: 0.7, pal: 0 },
    { x: 188, y: 269, r: 46, rot: 1.7, pal: 0 },
    { x: 252, y: 241, r: 56, rot: 0.5, pal: 0 },
    { x: 316, y: 231, r: 54, rot: 1.9, pal: 1 },
    { x: 378, y: 255, r: 52, rot: 2.7, pal: 0 },
    { x: 424, y: 281, r: 42, rot: 1.1, pal: 1 },
    { x: 172, y: 323, r: 44, rot: 0.3, pal: 0 },
    { x: 224, y: 313, r: 52, rot: 2.1, pal: 0 },
    { x: 290, y: 297, r: 56, rot: 0.8, pal: 0 },
    { x: 352, y: 313, r: 52, rot: 1.6, pal: 1 },
    { x: 402, y: 335, r: 42, rot: 2.4, pal: 0 },
    { x: 260, y: 363, r: 44, rot: 1.0, pal: 0 },
    { x: 322, y: 365, r: 44, rot: 2.0, pal: 1 },

    { x: 300, y: 255, r: 46, rot: 0.4, pal: 0 },
    { x: 360, y: 269, r: 42, rot: 1.5, pal: 0 },
    { x: 236, y: 281, r: 42, rot: 2.5, pal: 0 },
  ];

  function drawStems(g) {
    const stems = [
      { pts: [[326, 486], [314, 548], [311, 606], [305, 650]], w: 4.2, c: '#8a6858' },
      { pts: [[332, 486], [336, 552], [341, 612], [344, 656]], w: 4.6, c: '#7a5a4c' },
      { pts: [[340, 486], [352, 548], [368, 598], [381, 634]], w: 4.0, c: '#96735f' },
      { pts: [[345, 486], [364, 536], [385, 574], [399, 600]], w: 3.5, c: '#7e5f52' },
    ];
    g.save();
    g.lineCap = 'round';
    for (const s of stems) {
      g.beginPath();
      g.moveTo(s.pts[0][0], s.pts[0][1]);
      for (let i = 1; i < s.pts.length - 1; i++) {
        const mx = (s.pts[i][0] + s.pts[i + 1][0]) / 2;
        const my = (s.pts[i][1] + s.pts[i + 1][1]) / 2;
        g.quadraticCurveTo(s.pts[i][0], s.pts[i][1], mx, my);
      }
      const last = s.pts[s.pts.length - 1];
      g.lineTo(last[0], last[1]);
      g.lineWidth = s.w;
      g.strokeStyle = s.c;
      g.stroke();
      g.lineWidth = s.w * 0.34;
      g.strokeStyle = 'rgba(255,226,206,0.35)';
      g.stroke();
    }
    g.restore();
  }

  function wrapEdge(g, pts) {
    g.moveTo(pts[0][0], pts[0][1]);
    g.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
  }

  function drawWrap(g) {
    g.save();
    g.beginPath();
    wrapEdge(g, [[180, 341], [196, 417], [312, 473]]);
    g.quadraticCurveTo(320, 481, 328, 480);
    g.lineTo(344, 478);
    g.quadraticCurveTo(352, 477, 358, 465);
    wrapEdge(g, [[356, 478], [424, 403], [438, 331]]);
    g.closePath();
    const fill = g.createLinearGradient(180, 345, 430, 475);
    fill.addColorStop(0, 'rgba(255,238,240,0.16)');
    fill.addColorStop(0.45, 'rgba(240,214,228,0.1)');
    fill.addColorStop(1, 'rgba(214,188,224,0.13)');
    g.fillStyle = fill;
    g.fill();

    const kx = KNOT.x;
    const ky = KNOT.y;
    const pleats = 15;
    for (let i = 0; i < pleats; i++) {
      const t = i / (pleats - 1);
      const tx = 184 + t * 252;
      const ty = 347 - Math.sin(t * Math.PI) * 18;
      const bend = (t - 0.5) * 26;
      g.beginPath();
      g.moveTo(kx + (t - 0.5) * 22, ky - 4);
      g.quadraticCurveTo(kx + (t - 0.5) * 20 + bend, 411, tx, ty);
      g.lineWidth = i % 3 === 0 ? 1.15 : 0.8;
      g.strokeStyle = i % 3 === 0 ? 'rgba(255,242,244,0.34)' : 'rgba(255,238,242,0.2)';
      g.stroke();
    }

    for (const y0 of [391, 423, 451]) {
      const k = (475 - y0) / (475 - 347);
      const spread = 1 - k * 0.64;
      g.beginPath();
      g.moveTo(kx - 142 * spread, y0 + 4);
      g.quadraticCurveTo(kx, y0 - 22 - (1 - k) * 8, kx + 132 * spread, y0 - 4);
      g.lineWidth = 0.8;
      g.strokeStyle = 'rgba(255,240,244,0.16)';
      g.stroke();
    }

    g.lineWidth = 1.4;
    g.strokeStyle = 'rgba(255,240,244,0.45)';
    g.beginPath();
    wrapEdge(g, [[180, 341], [196, 417], [312, 473]]);
    g.stroke();
    g.beginPath();
    wrapEdge(g, [[356, 478], [424, 403], [438, 331]]);
    g.stroke();
    g.restore();
  }

  // Шёлковый бант: две петли с бликами и складками, два волнистых хвостика, узел.
  function drawBow(g) {
    const { x: kx, y: ky } = KNOT;
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    function grad(x0, y0, x1, y1) {
      const gr = g.createLinearGradient(kx + x0, ky + y0, kx + x1, ky + y1);
      gr.addColorStop(0, '#33246f');
      gr.addColorStop(0.22, '#5846a8');
      gr.addColorStop(0.48, '#9d8be8');
      gr.addColorStop(0.62, '#cdbdfb');
      gr.addColorStop(0.76, '#7f6dd4');
      gr.addColorStop(1, '#3a2a78');
      return gr;
    }
    const OUTLINE = 'rgba(24,15,60,0.6)';
    function silk(p, gr) {
      g.fillStyle = gr;
      g.fill(p);
      g.lineWidth = 1.6;
      g.strokeStyle = OUTLINE;
      g.stroke(p);
    }

    // ---- хвостики ----
    const tailL = new Path2D();
    tailL.moveTo(kx - 10, ky + 4);
    tailL.bezierCurveTo(kx - 16, ky + 36, kx - 34, ky + 64, kx - 58, ky + 90);
    tailL.lineTo(kx - 66, ky + 122);
    tailL.lineTo(kx - 48, ky + 110);
    tailL.lineTo(kx - 42, ky + 134);
    tailL.bezierCurveTo(kx - 26, ky + 106, kx - 10, ky + 74, kx - 2, ky + 38);
    tailL.bezierCurveTo(kx - 1, ky + 24, kx + 2, ky + 12, kx + 4, ky + 6);
    tailL.closePath();
    silk(tailL, grad(-60, 0, -10, 130));

    let ln = new Path2D();
    ln.moveTo(kx - 14, ky + 26);
    ln.bezierCurveTo(kx - 22, ky + 52, kx - 36, ky + 74, kx - 50, ky + 96);
    g.lineWidth = 3.2;
    g.strokeStyle = 'rgba(34,22,84,0.4)';
    g.stroke(ln);
    ln = new Path2D();
    ln.moveTo(kx - 9, ky + 22);
    ln.bezierCurveTo(kx - 15, ky + 46, kx - 28, ky + 66, kx - 42, ky + 84);
    g.lineWidth = 2.6;
    g.strokeStyle = 'rgba(232,222,255,0.5)';
    g.stroke(ln);

    const tailR = new Path2D();
    tailR.moveTo(kx + 6, ky + 6);
    tailR.bezierCurveTo(kx + 12, ky + 38, kx + 28, ky + 66, kx + 50, ky + 88);
    tailR.lineTo(kx + 58, ky + 118);
    tailR.lineTo(kx + 40, ky + 106);
    tailR.lineTo(kx + 34, ky + 130);
    tailR.bezierCurveTo(kx + 20, ky + 104, kx + 6, ky + 76, kx - 4, ky + 42);
    tailR.bezierCurveTo(kx - 4, ky + 26, kx - 2, ky + 14, kx, ky + 6);
    tailR.closePath();
    silk(tailR, grad(0, 0, 56, 128));

    ln = new Path2D();
    ln.moveTo(kx + 8, ky + 28);
    ln.bezierCurveTo(kx + 16, ky + 52, kx + 28, ky + 72, kx + 42, ky + 92);
    g.lineWidth = 3.2;
    g.strokeStyle = 'rgba(34,22,84,0.4)';
    g.stroke(ln);
    ln = new Path2D();
    ln.moveTo(kx + 6, ky + 24);
    ln.bezierCurveTo(kx + 12, ky + 46, kx + 24, ky + 66, kx + 36, ky + 82);
    g.lineWidth = 2.6;
    g.strokeStyle = 'rgba(232,222,255,0.5)';
    g.stroke(ln);

    // ---- петли ----
    const loopL = new Path2D();
    loopL.moveTo(kx - 4, ky - 2);
    loopL.bezierCurveTo(kx - 22, ky - 38, kx - 56, ky - 68, kx - 86, ky - 66);
    loopL.bezierCurveTo(kx - 110, ky - 64, kx - 114, ky - 36, kx - 92, ky - 22);
    loopL.bezierCurveTo(kx - 68, ky - 6, kx - 36, ky + 6, kx - 8, ky + 10);
    loopL.closePath();
    silk(loopL, grad(-108, -68, -6, 10));

    // объём и складки левой петли
    g.save();
    g.clip(loopL);
    ln = new Path2D();
    ln.moveTo(kx - 10, ky + 8);
    ln.bezierCurveTo(kx - 38, ky + 4, kx - 70, ky - 10, kx - 90, ky - 28);
    g.lineWidth = 17;
    g.strokeStyle = 'rgba(36,22,92,0.4)';
    g.stroke(ln);
    ln = new Path2D();
    ln.moveTo(kx - 16, ky - 12);
    ln.bezierCurveTo(kx - 36, ky - 40, kx - 62, ky - 60, kx - 88, ky - 60);
    g.lineWidth = 11;
    g.strokeStyle = 'rgba(240,232,255,0.5)';
    g.stroke(ln);
    for (const [ax, ay, bx, by, cx2, cy2, col, w] of [
      [-12, -2, -34, -22, -46, -30, 'rgba(36,22,92,0.45)', 5],
      [-12, 2, -40, -8, -56, -14, 'rgba(36,22,92,0.35)', 4.5],
      [-8, -6, -28, -36, -38, -46, 'rgba(238,229,255,0.5)', 4.5],
      [-20, -10, -52, -46, -70, -54, 'rgba(240,232,255,0.42)', 4],
    ]) {
      ln = new Path2D();
      ln.moveTo(kx + ax, ky + ay);
      ln.quadraticCurveTo(kx + bx, ky + by, kx + cx2, ky + cy2);
      g.lineWidth = w;
      g.strokeStyle = col;
      g.stroke(ln);
    }
    g.restore();

    const loopR = new Path2D();
    loopR.moveTo(kx + 4, ky - 2);
    loopR.bezierCurveTo(kx + 24, ky - 40, kx + 58, ky - 70, kx + 90, ky - 64);
    loopR.bezierCurveTo(kx + 114, ky - 59, kx + 116, ky - 30, kx + 92, ky - 16);
    loopR.bezierCurveTo(kx + 68, ky - 2, kx + 36, ky + 8, kx + 8, ky + 10);
    loopR.closePath();
    silk(loopR, grad(6, -66, 112, 10));

    g.save();
    g.clip(loopR);
    ln = new Path2D();
    ln.moveTo(kx + 10, ky + 8);
    ln.bezierCurveTo(kx + 40, ky + 4, kx + 72, ky - 6, kx + 94, ky - 22);
    g.lineWidth = 17;
    g.strokeStyle = 'rgba(36,22,92,0.4)';
    g.stroke(ln);
    ln = new Path2D();
    ln.moveTo(kx + 18, ky - 12);
    ln.bezierCurveTo(kx + 38, ky - 40, kx + 64, ky - 60, kx + 92, ky - 58);
    g.lineWidth = 11;
    g.strokeStyle = 'rgba(240,232,255,0.5)';
    g.stroke(ln);
    for (const [ax, ay, bx, by, cx2, cy2, col, w] of [
      [12, -2, 34, -24, 48, -32, 'rgba(36,22,92,0.45)', 5],
      [12, 2, 40, -8, 58, -14, 'rgba(36,22,92,0.35)', 4.5],
      [8, -6, 30, -38, 42, -48, 'rgba(238,229,255,0.5)', 4.5],
      [22, -10, 54, -46, 74, -52, 'rgba(240,232,255,0.42)', 4],
    ]) {
      ln = new Path2D();
      ln.moveTo(kx + ax, ky + ay);
      ln.quadraticCurveTo(kx + bx, ky + by, kx + cx2, ky + cy2);
      g.lineWidth = w;
      g.strokeStyle = col;
      g.stroke(ln);
    }
    g.restore();

    // ---- узел ----
    g.beginPath();
    g.ellipse(kx, ky + 3, 19, 16, -0.12, 0, TAU);
    g.fillStyle = grad(-19, -14, 19, 18);
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = OUTLINE;
    g.stroke();
    ln = new Path2D();
    ln.moveTo(kx - 11, ky + 1);
    ln.quadraticCurveTo(kx - 2, ky - 6, kx + 8, ky - 2);
    g.lineWidth = 3.4;
    g.strokeStyle = 'rgba(240,232,255,0.55)';
    g.stroke(ln);
    ln = new Path2D();
    ln.moveTo(kx - 8, ky + 10);
    ln.quadraticCurveTo(kx + 2, ky + 7, kx + 10, ky + 9);
    g.lineWidth = 3.4;
    g.strokeStyle = 'rgba(34,22,84,0.45)';
    g.stroke(ln);
    g.beginPath();
    g.ellipse(kx - 5, ky - 3, 5, 3.2, -0.5, 0, TAU);
    g.fillStyle = 'rgba(248,242,255,0.75)';
    g.fill();
    g.restore();
  }

  function drawBouquet(g) {
    const rand = rng(2026);
    g.save();
    drawStems(g);
    drawWrap(g);

    // стебли внутри упаковки — веером от перевязи к цветам
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const tx = 196 + t * 232 + (rand() - 0.5) * 10;
      const ty = 373 + Math.sin(t * Math.PI) * 10 + (rand() - 0.5) * 16;
      g.beginPath();
      g.moveTo(KNOT.x + (t - 0.5) * 16, KNOT.y - 2);
      g.quadraticCurveTo(KNOT.x + (t - 0.5) * 26, 427, tx, ty);
      g.lineWidth = 1.5 + rand() * 1.4;
      g.strokeStyle = i % 2 ? 'rgba(150,112,94,0.72)' : 'rgba(196,158,138,0.5)';
      g.stroke();
    }
    g.restore();

    for (const f of FLOWERS) drawFlower(g, f, rand);

    // чашелистики у основания цветов
    g.save();
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const bx = 212 + t * 208 + (rand() - 0.5) * 16;
      const by = 373 + Math.sin(t * Math.PI) * 16 + (rand() - 0.5) * 10;
      g.beginPath();
      g.ellipse(bx, by, 7 + rand() * 4, 3 + rand() * 2, rand() * Math.PI, 0, TAU);
      g.fillStyle = i % 2 ? 'rgba(96,58,74,0.55)' : 'rgba(128,76,92,0.45)';
      g.fill();
    }
    g.restore();

    drawBow(g);
    g.restore();
  }

  return { FRAME, MOON, PALETTES, rng, clamp, drawBouquet, drawBackBranches, drawFallingPetal };
})();
