import { CROP_MIN } from './constants';
import type { CropRect } from './types';

export function rotateRect(rect: CropRect | null, dir: number): CropRect {
  const r = rect || { x: 0, y: 0, w: 1, h: 1 };
  return dir > 0
    ? { x: 1 - (r.y + r.h), y: r.x, w: r.h, h: r.w }
    : { x: r.y, y: 1 - (r.x + r.w), w: r.h, h: r.w };
}

export function clampRect(r: CropRect): CropRect {
  const w = Math.max(CROP_MIN, Math.min(1, r.w));
  const h = Math.max(CROP_MIN, Math.min(1, r.h));
  const x = Math.max(0, Math.min(1 - w, r.x));
  const y = Math.max(0, Math.min(1 - h, r.y));
  return { x, y, w, h };
}

export function applyAspectToRect(r: CropRect, ratio: number, anchor: 'se' | 'nw'): CropRect {
  if (!ratio) return r;
  let w = r.w;
  let h = r.h;
  if (w / h > ratio) h = w / ratio;
  else w = h * ratio;
  if (w > 1) { w = 1; h = w / ratio; }
  if (h > 1) { h = 1; w = h * ratio; }
  let x = r.x;
  let y = r.y;
  if (anchor === 'se') {
    x = r.x;
    y = r.y;
  } else {
    x = r.x + r.w - w;
    y = r.y + r.h - h;
  }
  return clampRect({ x, y, w, h });
}

export function cropRatio(aspect: 'free' | 'orig' | '1' | 'a4', rw: number, rh: number): number {
  if (aspect === '1') return 1;
  if (aspect === 'a4') return 210 / 297;
  if (aspect === 'orig') return rw / rh;
  return 0;
}

/** Converts a desired on-screen pixel aspect ratio into a normalized-rect ratio. */
export function normalizedCropRatio(aspect: 'free' | 'orig' | '1' | 'a4', rw: number, rh: number): number {
  const pixelRatio = cropRatio(aspect, rw, rh);
  return pixelRatio && rw > 0 ? (pixelRatio * rh) / rw : 0;
}
