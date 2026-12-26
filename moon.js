'use strict';

// Процедурная луна: реголит, моря с изрезанными берегами, кратеры с рельефом
// (свет сверху-слева), лучевые системы и лимбовое затемнение.
window.Moon = (function () {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  function hash(ix, iy, seed) {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function noise2(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed);
    const c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function fbm(x, y, oct, seed) {
    let v = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      v += amp * noise2(x * f, y * f, seed + i * 17);
      norm += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return v / norm;
  }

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

  // «Моря»: [cx, cy, rx, ry, rot, вес] в единичных координатах диска.
  const MARIA = [
    [-0.36, -0.30, 0.36, 0.30, -0.35, 1], [-0.20, -0.42, 0.28, 0.20, 0.20, 0.95], [-0.50, -0.10, 0.27, 0.32, 0.45, 0.95],
    [-0.26, -0.08, 0.22, 0.17, 0.10, 0.85],
    [0.05, -0.36, 0.23, 0.19, 0.15, 1], [0.27, -0.15, 0.30, 0.23, 0.30, 1], [0.38, 0.05, 0.22, 0.20, 0.15, 0.9],
    [0.13, -0.02, 0.17, 0.14, 0, 0.85],
    [0.58, -0.20, 0.085, 0.11, 0.10, 1],
    [0.52, 0.16, 0.20, 0.14, -0.35, 0.95], [0.58, 0.28, 0.11, 0.085, 0.10, 0.85], [0.33, 0.36, 0.13, 0.11, 0.20, 0.9],
    [-0.30, 0.32, 0.28, 0.22, 0.35, 0.95], [-0.15, 0.45, 0.21, 0.15, 0.15, 0.9], [-0.43, 0.45, 0.12, 0.095, 0, 0.85],
    [-0.52, 0.37, 0.11, 0.09, 0, 0.85],
    [-0.30, -0.60, 0.24, 0.08, 0.12, 0.9], [-0.05, -0.66, 0.22, 0.07, 0.02, 0.9], [0.20, -0.61, 0.17, 0.07, -0.20, 0.9],
    [-0.62, 0.10, 0.16, 0.23, 0.15, 0.9],
  ].map(function (m) {
    return {
      cx: m[0], cy: m[1], rx: m[2], ry: m[3], w: m[5],
      cr: Math.cos(m[4]), sr: Math.sin(m[4]),
    };
  });

  function seaAt(u, v, n1, n2) {
    let f = 0;
    const wob = (n1 - 0.5) * 0.42 + (n2 - 0.5) * 0.16;
    for (let i = 0; i < MARIA.length; i++) {
      const m = MARIA[i];
      const dx = (u - m.cx) * m.cr + (v - m.cy) * m.sr;
      const dy = -(u - m.cx) * m.sr + (v - m.cy) * m.cr;
      const q = (dx * dx) / (m.rx * m.rx) + (dy * dy) / (m.ry * m.ry);
      if (q >= 1.7) continue;
      const t = (1 - Math.sqrt(q)) * m.w + wob;
      if (t > f) f = t;
    }
    return clamp(f * 1.5, 0, 1);
  }

  function render(N) {
    N = N || 896;
    const c = N / 2;
    const R = N / 2 - 6;

    const cv = document.createElement('canvas');
    cv.width = N; cv.height = N;
    const g = cv.getContext('2d');
    const img = g.createImageData(N, N);
    const data = img.data;

    // ---- кратеры ----
    const rand = rng(4242);
    const craters = [
      // крупные именные: u, v, радиус, яркость ореола
      [0.02, 0.50, 0.048, 1.0],    // Тихо
      [-0.22, 0.06, 0.040, 0.9],   // Коперник
      [-0.44, 0.12, 0.028, 0.8],   // Кеплер
      [-0.50, -0.24, 0.024, 0.9],  // Аристарх
      [0.36, -0.24, 0.026, 0.7],   // Прокл
      [0.20, 0.50, 0.036, 0.7],
      [-0.14, 0.62, 0.028, 0.6],
      [0.52, 0.36, 0.030, 0.6],
      [0.42, -0.46, 0.024, 0.5],
      [-0.36, -0.52, 0.028, 0.5],
      [-0.62, -0.04, 0.024, 0.5],
      [0.12, -0.10, 0.030, 0.6],
      [-0.08, 0.20, 0.034, 0.6],
      [0.30, 0.12, 0.028, 0.5],
    ].map(function (a) { return { u: a[0], v: a[1], r: a[2], glow: a[3] }; });

    for (let i = 0; i < 170; i++) {
      const a = rand() * TAU;
      const d = Math.sqrt(rand()) * 0.96;
      const r = 0.0045 + Math.pow(rand(), 3.2) * 0.028;
      craters.push({ u: Math.cos(a) * d, v: Math.sin(a) * d, r, glow: 0 });
    }
    for (let i = 0; i < 12; i++) {
      const a = rand() * TAU;
      const d = Math.sqrt(rand()) * 0.86;
      craters.push({ u: Math.cos(a) * d, v: Math.sin(a) * d, r: 0.026 + rand() * 0.022, glow: rand() < 0.4 ? 0.4 : 0 });
    }

    // пространственная сетка, чтобы не перебирать все кратеры на каждый пиксель
    const CELL = 28;
    const cols = Math.ceil(N / CELL);
    const grid = new Array(cols * cols);
    for (const k of craters) {
      k.px = c + k.u * R;
      k.py = c + k.v * R;
      k.rp = k.r * R;
      if (k.rp < 1.1) k.rp = 1.1;
      const ext = k.rp * 1.9 + 1;
      const x0 = Math.max(0, Math.floor((k.px - ext) / CELL));
      const x1 = Math.min(cols - 1, Math.floor((k.px + ext) / CELL));
      const y0 = Math.max(0, Math.floor((k.py - ext) / CELL));
      const y1 = Math.min(cols - 1, Math.floor((k.py + ext) / CELL));
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          const id = gy * cols + gx;
          if (!grid[id]) grid[id] = [];
          grid[id].push(k);
        }
      }
    }

    const INV_SQRT2 = 0.70710678;

    // ---- пиксели ----
    for (let py = 0; py < N; py++) {
      const v = (py + 0.5 - c) / R;
      const rowBase = py * N * 4;
      const gy = Math.floor(py / CELL);
      for (let px = 0; px < N; px++) {
        const u = (px + 0.5 - c) / R;
        const d2 = u * u + v * v;
        if (d2 > 1.012) continue;
        const rr = Math.sqrt(d2);
        const edge = clamp((1 - rr) * R + 0.5, 0, 1);
        if (edge <= 0) continue;

        // шум рельефа: крупный, средний, мелкий
        const n1 = fbm(u * 2.2 + 3.1, v * 2.2 + 7.7, 3, 11);
        const n2 = fbm(u * 7.5 + 1.3, v * 7.5 + 4.4, 3, 29);
        const n3 = noise2(u * 38 + 2.1, v * 38 + 5.3, 47);

        const sea = seaAt(u, v, n1, n2);
        // мягкий переход: smoothstep
        const s = sea * sea * (3 - 2 * sea);

        // материки: светлый серебристо-тёплый камень
        const h = 1.0 + (n1 - 0.5) * 0.11 + (n2 - 0.5) * 0.06 + (n3 - 0.5) * 0.035;
        let r = h;
        let gg = h * 0.985;
        let b = h * 0.955;

        // моря: холодный серо-синий базальт
        const m = 0.52 + (n2 - 0.5) * 0.15 + (n1 - 0.5) * 0.1 + (n3 - 0.5) * 0.045;
        r = r * (1 - s) + m * 0.88 * s;
        gg = gg * (1 - s) + m * 0.92 * s;
        b = b * (1 - s) + m * 1.01 * s;

        // кратеры
        const cellList = grid[gy * cols + Math.floor(px / CELL)];
        if (cellList) {
          for (let i = 0; i < cellList.length; i++) {
            const k = cellList[i];
            const dx = px + 0.5 - k.px;
            const dy = py + 0.5 - k.py;
            const q = Math.sqrt(dx * dx + dy * dy) / k.rp;
            if (q > 1.9) continue;
            const litS = clamp((dx * -INV_SQRT2 + dy * -INV_SQRT2) / k.rp, -1.15, 1.15);
            const str = clamp(k.rp / 7, 0.32, 1) * (1 - 0.35 * s);
            let dl = 0;
            // гребень: светлый со стороны света, тёмный в тени
            const t = (q - 1.0) / 0.16;
            const rim = Math.exp(-t * t);
            dl += rim * 0.28 * litS;
            // чаша
            if (q < 1) {
              const bowl = 1 - q * q;
              dl += bowl * (-0.14 + 0.05 * litS);
              if (k.rp > 11) {
                const pk = 1 - q / 0.34;
                if (pk > 0) dl += pk * pk * 0.12;
              }
            }
            // светлый ореол выброса у ярких кратеров
            if (k.glow) {
              const eg = (q - 0.55) / 0.8;
              dl += k.glow * 0.11 * Math.exp(-eg * eg);
            }
            r += dl * str; gg += dl * str; b += dl * str * 0.96;
          }
        }

        // объём: лимбовое затемнение и лёгкий уклон к свету
        const limb = 1 - 0.24 * Math.pow(d2, 3.0);
        const dir = 1 + 0.05 * (-u * 0.7 - v * 0.7);
        const k2 = limb * dir;
        const i4 = rowBase + px * 4;
        data[i4] = clamp(r * k2, 0, 1) * 255;
        data[i4 + 1] = clamp(gg * k2, 0, 1) * 255;
        data[i4 + 2] = clamp(b * k2, 0, 1) * 255;
        data[i4 + 3] = edge * 255;
      }
    }
    g.putImageData(img, 0, 0);

    // ---- лучевые системы поверх рельефа (только внутри диска) ----
    g.save();
    g.beginPath();
    g.arc(c, c, R - 0.5, 0, TAU);
    g.clip();
    g.globalCompositeOperation = 'source-atop';
    const k = N / 896;

    function rays(cu, cv, count, r0, lenMin, lenMax, alpha, a0, a1, wBase) {
      const x0 = c + cu * R;
      const y0 = c + cv * R;
      g.lineCap = 'round';
      for (let i = 0; i < count; i++) {
        const a = a0 + rand() * (a1 - a0);
        const len = R * (lenMin + rand() * (lenMax - lenMin));
        const x1 = x0 + Math.cos(a) * r0 * R;
        const y1 = y0 + Math.sin(a) * r0 * R;
        const x2 = x0 + Math.cos(a) * len;
        const y2 = y0 + Math.sin(a) * len;
        const gr = g.createLinearGradient(x1, y1, x2, y2);
        gr.addColorStop(0, 'rgba(255,252,240,' + alpha + ')');
        gr.addColorStop(0.45, 'rgba(255,250,236,' + (alpha * 0.42) + ')');
        gr.addColorStop(1, 'rgba(255,250,236,0)');
        g.strokeStyle = gr;
        g.lineWidth = (wBase + rand() * wBase) * k;
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
      }
      // яркое ядро
      const p = g.createRadialGradient(x0, y0, 0, x0, y0, r0 * R * 3.2);
      p.addColorStop(0, 'rgba(255,253,244,' + Math.min(0.95, alpha * 1.6) + ')');
      p.addColorStop(0.35, 'rgba(255,250,238,' + (alpha * 0.55) + ')');
      p.addColorStop(1, 'rgba(255,250,238,0)');
      g.fillStyle = p;
      g.beginPath();
      g.arc(x0, y0, r0 * R * 3.2, 0, TAU);
      g.fill();
    }
    rays(0.02, 0.5, 44, 0.048, 0.22, 0.98, 0.5, -2.78, -0.36, 2.4);  // Тихо
    rays(0.02, 0.5, 12, 0.048, 0.18, 0.62, 0.38, 0.12, 2.5, 2);
    rays(-0.22, 0.06, 18, 0.04, 0.13, 0.46, 0.42, 0, TAU, 2.2);      // Коперник
    rays(-0.44, 0.12, 9, 0.028, 0.1, 0.32, 0.32, 0, TAU, 1.8);      // Кеплер
    rays(-0.5, -0.24, 8, 0.024, 0.1, 0.32, 0.36, 0, TAU, 1.8);      // Аристарх

    // мягкий тёплый свет сверху-слева и тень снизу-справа
    let sh = g.createRadialGradient(c - R * 0.36, c - R * 0.4, R * 0.25, c - R * 0.04, c - R * 0.02, R * 1.08);
    sh.addColorStop(0, 'rgba(20,26,58,0)');
    sh.addColorStop(0.62, 'rgba(20,26,58,0.05)');
    sh.addColorStop(0.9, 'rgba(16,22,52,0.18)');
    sh.addColorStop(1, 'rgba(10,16,44,0.44)');
    g.fillStyle = sh;
    g.fillRect(0, 0, N, N);
    let lit = g.createRadialGradient(c - R * 0.38, c - R * 0.42, 0, c - R * 0.38, c - R * 0.42, R * 1.15);
    lit.addColorStop(0, 'rgba(255,250,232,0.34)');
    lit.addColorStop(0.5, 'rgba(255,246,226,0.09)');
    lit.addColorStop(1, 'rgba(255,246,226,0)');
    g.fillStyle = lit;
    g.fillRect(0, 0, N, N);
    g.restore();

    return cv;
  }

  return { render };
})();
