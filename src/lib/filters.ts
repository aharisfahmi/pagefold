import { resolveEngine } from './constants';
import { clamp255 } from './util';
import type { Adjust, Engine, FilterValue } from './types';

const FILTER_LOCAL_MAX_PIXELS = 24000000;

function luminanceAt(d: Uint8ClampedArray, i: number): number {
  return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
}

function buildLuminanceIntegral(data: Uint8ClampedArray, w: number, h: number): Float64Array {
  const W = w + 1;
  const integral = new Float64Array(W * (h + 1));
  for (let y = 1; y <= h; y++) {
    let row = 0;
    const base = y * W;
    const prev = (y - 1) * W;
    let pi = (y - 1) * w * 4;
    for (let x = 1; x <= w; x++) {
      row += luminanceAt(data, pi);
      integral[base + x] = integral[prev + x] + row;
      pi += 4;
    }
  }
  return integral;
}

function boxMean(integral: Float64Array, w: number, h: number, x: number, y: number, r: number): number {
  const W = w + 1;
  const x1 = Math.max(0, x - r);
  const x2 = Math.min(w - 1, x + r);
  const y1 = Math.max(0, y - r);
  const y2 = Math.min(h - 1, y + r);
  const area = (x2 - x1 + 1) * (y2 - y1 + 1);
  const sum = integral[(y2 + 1) * W + (x2 + 1)] - integral[y1 * W + (x2 + 1)] - integral[(y2 + 1) * W + x1] + integral[y1 * W + x1];
  return sum / area;
}

function luminanceHistogram(data: Uint8ClampedArray): Uint32Array {
  const hist = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) hist[Math.round(luminanceAt(data, i))] += 1;
  return hist;
}

function otsuFromHistogram(hist: Uint32Array, total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let weightB = 0;
  let best = 0;
  let threshold = 127;
  for (let i = 0; i < 256; i++) {
    weightB += hist[i];
    if (!weightB) continue;
    const weightF = total - weightB;
    if (!weightF) break;
    sumB += i * hist[i];
    const meanB = sumB / weightB;
    const meanF = (sum - sumB) / weightF;
    const between = weightB * weightF * (meanB - meanF) * (meanB - meanF);
    if (between > best) { best = between; threshold = i; }
  }
  return threshold;
}

function percentileLevels(data: Uint8ClampedArray): { low: number; high: number } {
  const hist = luminanceHistogram(data);
  const total = data.length / 4;
  const lowCount = total * 0.02;
  const highCount = total * 0.98;
  let acc = 0;
  let low = 0;
  let high = 255;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= lowCount) { low = i; break; } }
  acc = 0;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= highCount) { high = i; break; } }
  if (high <= low + 4) { low = Math.max(0, low - 4); high = Math.min(255, low + 8); }
  return { low, high };
}

function filterGrayscale(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const v = luminanceAt(data, i);
    data[i] = data[i + 1] = data[i + 2] = v;
  }
}

function filterScanBw(data: Uint8ClampedArray, w: number, h: number, integral: Float64Array | null, globalThreshold: number, bias: number): void {
  const radius = Math.max(6, Math.round(Math.min(w, h) / 16));
  const factor = 0.86 - (Number(bias) || 0) * 0.0018;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      const i = row + x * 4;
      const l = luminanceAt(data, i);
      const threshold = integral ? boxMean(integral, w, h, x, y, radius) * factor : globalThreshold + (Number(bias) || 0) * 0.6;
      const v = l < threshold ? 0 : 255;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
}

function normalizedLuminance(data: Uint8ClampedArray, w: number, h: number, integral: Float64Array | null, levels: { low: number; high: number } | null): Float32Array {
  const gray = new Float32Array(w * h);
  const radius = Math.max(12, Math.round(Math.min(w, h) / 18));
  const span = levels ? Math.max(8, levels.high - levels.low) : 1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    const grow = y * w;
    for (let x = 0; x < w; x++) {
      const l = luminanceAt(data, row + x * 4);
      let v: number;
      if (integral) {
        const bg = Math.max(16, boxMean(integral, w, h, x, y, radius));
        v = (l / bg) * 250;
      } else {
        v = (((l - (levels?.low ?? 0)) / span) * 255);
      }
      gray[grow + x] = clamp255(v);
    }
  }
  return gray;
}

function filterBlueprint(data: Uint8ClampedArray, w: number, h: number, integral: Float64Array | null, levels: { low: number; high: number } | null): void {
  const gray = normalizedLuminance(data, w, h, integral, levels);
  for (let p = 0; p < gray.length; p++) {
    const i = p * 4;
    const inv = 255 - gray[p];
    data[i] = clamp255(16 + inv * 0.10);
    data[i + 1] = clamp255(48 + inv * 0.38);
    data[i + 2] = clamp255(112 + inv * 0.55);
    data[i + 3] = 255;
  }
}

function filterPencil(data: Uint8ClampedArray, w: number, h: number, integral: Float64Array | null, levels: { low: number; high: number } | null): void {
  const gray = normalizedLuminance(data, w, h, integral, levels);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const x0 = x > 0 ? x - 1 : x;
      const x1 = x < w - 1 ? x + 1 : x;
      const y0 = y > 0 ? y - 1 : y;
      const y1 = y < h - 1 ? y + 1 : y;
      const tl = gray[y0 * w + x0];
      const tc = gray[y0 * w + x];
      const tr = gray[y0 * w + x1];
      const ml = gray[y * w + x0];
      const mr = gray[y * w + x1];
      const bl = gray[y1 * w + x0];
      const bc = gray[y1 * w + x];
      const br = gray[y1 * w + x1];
      const gx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
      const gy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
      const mag = Math.sqrt(gx * gx + gy * gy);
      const v = clamp255(255 - mag * 1.15 - (255 - gray[p]) * 0.06);
      const i = p * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
}

function applyUnsharp(data: Uint8ClampedArray, w: number, h: number, amount: number): void {
  if (amount <= 0) return;
  const len = w * h;
  const tmp = new Float32Array(len * 3);
  const blur = new Float32Array(len * 3);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let c = 0; c < 3; c++) {
      for (let x = 0; x < w; x++) {
        const x0 = x > 0 ? x - 1 : x;
        const x1 = x < w - 1 ? x + 1 : x;
        let sum = 0;
        for (let xx = x0; xx <= x1; xx++) sum += data[(row + xx) * 4 + c];
        tmp[(row + x) * 3 + c] = sum / (x1 - x0 + 1);
      }
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : y;
    const y1 = y < h - 1 ? y + 1 : y;
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let yy = y0; yy <= y1; yy++) sum += tmp[(yy * w + x) * 3 + c];
        blur[(y * w + x) * 3 + c] = sum / (y1 - y0 + 1);
      }
    }
  }
  const k = amount * 2.6;
  for (let p = 0; p < len; p++) {
    const i = p * 4;
    const j = p * 3;
    for (let c = 0; c < 3; c++) data[i + c] = clamp255(data[i + c] + (data[i + c] - blur[j + c]) * k);
  }
}

function applyAdjustments(data: Uint8ClampedArray, w: number, h: number, adjust: Adjust | null): void {
  if (!adjust) return;
  const brightness = Number(adjust.brightness) || 0;
  const contrast = Number(adjust.contrast) || 0;
  const saturation = Number(adjust.saturation) || 0;
  const warmth = Number(adjust.warmth) || 0;
  if (brightness || contrast || saturation || warmth) {
    const cf = (259 * (contrast + 255)) / (255 * (259 - contrast));
    const bAdd = brightness * 1.15;
    const satF = 1 + saturation / 100;
    const warm = warmth * 0.7;
    for (let i = 0; i < data.length; i += 4) {
      let r = cf * (data[i] - 128) + 128 + bAdd;
      let g = cf * (data[i + 1] - 128) + 128 + bAdd;
      let b = cf * (data[i + 2] - 128) + 128 + bAdd;
      if (satF !== 1) {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * satF;
        g = l + (g - l) * satF;
        b = l + (b - l) * satF;
      }
      data[i] = clamp255(r + warm);
      data[i + 1] = clamp255(g + warm * 0.3);
      data[i + 2] = clamp255(b - warm);
    }
  }
  const sharpness = Number(adjust.sharpness) || 0;
  if (sharpness > 0) applyUnsharp(data, w, h, sharpness / 100);
}

function filterScanSoft(data: Uint8ClampedArray, w: number, h: number, integral: Float64Array | null, levels: { low: number; high: number } | null, sepia: boolean): void {
  const radius = Math.max(12, Math.round(Math.min(w, h) / 18));
  const span = levels ? Math.max(8, levels.high - levels.low) : 1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      const i = row + x * 4;
      const l = luminanceAt(data, i);
      let v: number;
      if (integral) {
        const bg = Math.max(16, boxMean(integral, w, h, x, y, radius));
        v = clamp255((l / bg) * 252);
      } else {
        v = clamp255(((l - (levels?.low ?? 0)) / span) * 255);
      }
      v = clamp255((v - 128) * 1.08 + 132);
      if (sepia) {
        data[i] = clamp255(v * 1.06 + 14);
        data[i + 1] = clamp255(v * 0.95 + 5);
        data[i + 2] = clamp255(v * 0.76 + 2);
      } else {
        data[i] = data[i + 1] = data[i + 2] = v;
      }
      data[i + 3] = 255;
    }
  }
}

function filterScanColor(data: Uint8ClampedArray, w: number, h: number, integral: Float64Array | null, levels: { low: number; high: number } | null): void {
  const radius = Math.max(12, Math.round(Math.min(w, h) / 18));
  const globalFactor = levels ? Math.min(2.6, Math.max(0.7, 250 / Math.max(32, levels.high))) : 1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      const i = row + x * 4;
      let factor = globalFactor;
      if (integral) {
        const bg = Math.max(16, boxMean(integral, w, h, x, y, radius));
        factor = Math.min(2.6, Math.max(0.7, 248 / bg));
      }
      const r = data[i] * factor;
      const g = data[i + 1] * factor;
      const b = data[i + 2] * factor;
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      data[i] = clamp255(l + (r - l) * 1.15);
      data[i + 1] = clamp255(l + (g - l) * 1.15);
      data[i + 2] = clamp255(l + (b - l) * 1.15);
      data[i + 3] = 255;
    }
  }
}

export function applyDocumentFilter(canvas: HTMLCanvasElement, filter: FilterValue, adjust: Adjust | null, baseEngine?: Engine | null): void {
  if (!filter || filter === 'none') return;
  const engine = resolveEngine(filter, baseEngine ?? undefined);
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return;
  if (engine === 'none' && !adjust) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  let image: ImageData;
  try {
    image = ctx.getImageData(0, 0, w, h);
  } catch {
    return;
  }
  const data = image.data;
  if (engine === 'gray') {
    filterGrayscale(data);
  } else if (engine === 'bw') {
    const integral = w * h <= FILTER_LOCAL_MAX_PIXELS ? buildLuminanceIntegral(data, w, h) : null;
    const globalThreshold = integral ? 0 : otsuFromHistogram(luminanceHistogram(data), w * h);
    filterScanBw(data, w, h, integral, globalThreshold, adjust ? adjust.threshold : 0);
  } else if (engine === 'scan' || engine === 'sepia' || engine === 'color' || engine === 'blueprint' || engine === 'pencil') {
    const integral = w * h <= FILTER_LOCAL_MAX_PIXELS ? buildLuminanceIntegral(data, w, h) : null;
    const levels = integral ? null : percentileLevels(data);
    if (engine === 'scan' || engine === 'sepia') filterScanSoft(data, w, h, integral, levels, engine === 'sepia');
    else if (engine === 'color') filterScanColor(data, w, h, integral, levels);
    else if (engine === 'blueprint') filterBlueprint(data, w, h, integral, levels);
    else filterPencil(data, w, h, integral, levels);
  }
  applyAdjustments(data, w, h, adjust);
  ctx.putImageData(image, 0, 0);
}
