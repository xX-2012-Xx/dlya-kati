'use strict';

// Превращает гладкую картинку в мозаику из «стразов» (diamond art)
// и собирает маленькие спрайты лепестков в том же стиле.
window.Mosaic = (function () {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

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

  // src — canvas w×h; opts: cell (лог. px), res (px вывода на лог. px), alphaMin,
  // sat, boost, jitter, sparkleRate, seed.
  function build(src, opts) {
    const w = src.width;
    const h = src.height;
    const cell = opts.cell;
    const res = opts.res;
    const alphaMin = opts.alphaMin != null ? opts.alphaMin : 16;
    const sat = opts.sat != null ? opts.sat : 1.14;
    const boost = opts.boost != null ? opts.boost : 1.06;
    const jitter = opts.jitter != null ? opts.jitter : 0.1;
    const sparkleRate = opts.sparkleRate != null ? opts.sparkleRate : 0.05;
    const sampleMul = opts.sampleMul != null ? opts.sampleMul : 1;
    const rand = rng(opts.seed || 1);

    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(h / cell);

    // усредняем цвет по каждой ячейке
    const sample = document.createElement('canvas');
    sample.width = cols;
    sample.height = rows;
    const sg = sample.getContext('2d', { willReadFrequently: true });
    sg.imageSmoothingEnabled = true;
    sg.imageSmoothingQuality = 'high';
    sg.drawImage(src, 0, 0, w, h, 0, 0, cols, rows);
    const data = sg.getImageData(0, 0, cols, rows).data;

    const cpx = cell * res; // размер ячейки в пикселях вывода
    const out = document.createElement('canvas');
    out.width = Math.round(cols * cpx);
    out.height = Math.round(rows * cpx);
    const g = out.getContext('2d');

    const gap = Math.max(0.7, cpx * 0.13);
    const bead = cpx - gap;
    const sparkles = [];
    const samples = [];

    // 1) основа-страз
    const cells = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const idx = (j * cols + i) * 4;
        const a = data[idx + 3];
        if (a < alphaMin) continue;
        const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
        const k = 1 + (rand() - 0.5) * jitter;
        const r = clamp((lum * 255 + (data[idx] - lum * 255) * sat) * boost * k + 4, 0, 255) | 0;
        const gg = clamp((lum * 255 + (data[idx + 1] - lum * 255) * sat) * boost * k + 4, 0, 255) | 0;
        const b = clamp((lum * 255 + (data[idx + 2] - lum * 255) * sat) * boost * k + 4, 0, 255) | 0;
        const am = clamp((a / 255) * 1.08, 0.1, 1);
        const x = i * cpx + gap / 2;
        const y = j * cpx + gap / 2;
        cells.push({ x, y, r, gg, b, am, lum });

        // точки для интро-анимации: «бусины света», которые слетаются в букет
        if (am > 0.6 && rand() < (0.022 + lum * 0.032) * sampleMul) {
          samples.push({ x: (i + 0.5) * cell, y: (j + 0.5) * cell, r, g: gg, b, lum });
        }

        if (lum > 0.42 && rand() < sparkleRate + Math.max(0, lum - 0.5) * 0.16) {
          sparkles.push({
            x: (i + 0.5) * cell,
            y: (j + 0.5) * cell,
            s: 0.9 + rand() * 1.4 + lum * 0.6,
            ph: rand() * Math.PI * 2,
            sp: 0.5 + rand() * 1.6,
            c: 'rgb(' + Math.min(255, r + ((255 - r) * 0.65 | 0)) + ',' +
              Math.min(255, gg + ((255 - gg) * 0.6 | 0)) + ',' +
              Math.min(255, b + ((255 - b) * 0.55 | 0)) + ')',
          });
        }
      }
    }

    // 2) нижняя грань (тень)
    g.fillStyle = 'rgba(8,4,14,0.34)';
    for (const c of cells) {
      g.globalAlpha = c.am;
      g.fillRect(c.x, c.y + bead * 0.7, bead, bead * 0.3);
    }
    // 3) верхняя грань (свет)
    for (const c of cells) {
      g.globalAlpha = c.am * (0.10 + c.lum * 0.26);
      g.fillStyle = '#fff6f8';
      g.fillRect(c.x, c.y, bead, bead * 0.3);
    }
    // 4) сам страз
    for (const c of cells) {
      g.globalAlpha = c.am;
      g.fillStyle = 'rgb(' + c.r + ',' + c.gg + ',' + c.b + ')';
      g.fillRect(c.x, c.y, bead, bead);
    }
    // 5) искорка-блик в верхнем левом уголке ярких стразов
    for (const c of cells) {
      if (c.lum < 0.5) continue;
      g.globalAlpha = c.am * (0.12 + (c.lum - 0.5) * 0.45);
      g.fillStyle = '#ffffff';
      const s = bead * 0.2;
      g.fillRect(c.x + bead * 0.13, c.y + bead * 0.13, s, s);
    }
    g.globalAlpha = 1;

    return {
      canvas: out,
      cols,
      rows,
      cell,
      res,
      cpx,
      logicalW: cols * cell,
      logicalH: rows * cell,
      sparkles,
      samples,
    };
  }

  return { build, rng };
})();
