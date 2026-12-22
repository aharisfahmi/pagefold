import { applyDocumentFilter } from './filters';
import { normRot } from './util';
import type { Adjust, CropRect, Engine, FilterValue } from './types';

export type Source = ImageBitmap | HTMLCanvasElement;

export interface RenderOptions {
  rotation?: number;
  crop?: CropRect | null;
  maxEdge?: number;
  fillWhite?: boolean;
  willRead?: boolean;
}

export interface CompressOptions {
  format: string;
  quality: number;
  maxEdge: number;
  rotation?: number;
  crop?: CropRect | null;
  filter?: FilterValue;
  adjust?: Adjust | null;
  baseEngine?: Engine | null;
}

export async function decodeBlob(blob: Blob): Promise<Source> {
  try {
    try {
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch (err) {
      if (err && (err as Error).name === 'TypeError') return await createImageBitmap(blob);
      throw err;
    }
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) throw new Error('The image has no dimensions');
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d')?.drawImage(img, 0, 0, w, h);
      return canvas;
    } catch {
      throw new Error('The image could not be decoded');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode image'))), type, quality);
  });
}

export function sourceWidth(src: Source): number {
  const s = src as unknown as { naturalWidth?: number; width?: number };
  return s.naturalWidth || s.width || 0;
}

export function sourceHeight(src: Source): number {
  const s = src as unknown as { naturalHeight?: number; height?: number };
  return s.naturalHeight || s.height || 0;
}

export function releaseSource(src: Source): void {
  if (typeof (src as ImageBitmap).close === 'function') {
    try { (src as ImageBitmap).close(); } catch { /* ignore */ }
  }
}

export async function getImageDims(blob: Blob): Promise<{ width: number; height: number }> {
  const src = await decodeBlob(blob);
  const w = sourceWidth(src);
  const h = sourceHeight(src);
  releaseSource(src);
  if (!w || !h) throw new Error('The image has no dimensions');
  return { width: w, height: h };
}

export async function renderBaseCanvas(blob: Blob, { rotation = 0, crop = null, maxEdge = 0, fillWhite = false, willRead = false }: RenderOptions = {}): Promise<HTMLCanvasElement> {
  const src = await decodeBlob(blob);
  const sw = sourceWidth(src);
  const sh = sourceHeight(src);
  if (!sw || !sh) throw new Error('The image has no dimensions');
  const rot = normRot(rotation);
  const rw = rot % 180 === 0 ? sw : sh;
  const rh = rot % 180 === 0 ? sh : sw;

  let base: CanvasImageSource = src;
  let rotated: HTMLCanvasElement | null = null;
  if (rot !== 0) {
    rotated = document.createElement('canvas');
    rotated.width = rw;
    rotated.height = rh;
    const rctx = rotated.getContext('2d');
    if (rctx) {
      rctx.save();
      if (rot === 90) { rctx.translate(rw, 0); rctx.rotate(Math.PI / 2); }
      else if (rot === 180) { rctx.translate(rw, rh); rctx.rotate(Math.PI); }
      else { rctx.translate(0, rh); rctx.rotate(-Math.PI / 2); }
      rctx.drawImage(src, 0, 0, sw, sh);
      rctx.restore();
    }
    base = rotated;
  }

  const cr = crop || { x: 0, y: 0, w: 1, h: 1 };
  const cx = Math.round(Math.max(0, Math.min(rw - 1, cr.x * rw)));
  const cy = Math.round(Math.max(0, Math.min(rh - 1, cr.y * rh)));
  const cw = Math.max(1, Math.min(rw - cx, Math.round(cr.w * rw)));
  const ch = Math.max(1, Math.min(rh - cy, Math.round(cr.h * rh)));

  let w = cw;
  let h = ch;
  if (maxEdge > 0 && Math.max(w, h) > maxEdge) {
    const scale = maxEdge / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: !!willRead });
  if (ctx) {
    if (fillWhite) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base, cx, cy, cw, ch, 0, 0, w, h);
  }
  releaseSource(src);
  if (rotated) { rotated.width = 0; rotated.height = 0; }
  return canvas;
}

export async function compressImage(blob: Blob, { format, quality, maxEdge, rotation = 0, crop = null, filter = 'none', adjust = null, baseEngine = null }: CompressOptions): Promise<{ blob: Blob; width: number; height: number }> {
  const useFilter = !!(filter && filter !== 'none');
  const canvas = await renderBaseCanvas(blob, {
    rotation, crop, maxEdge,
    fillWhite: format === 'image/jpeg',
    willRead: useFilter
  });
  const width = canvas.width;
  const height = canvas.height;
  if (useFilter) applyDocumentFilter(canvas, filter, adjust, baseEngine);
  const out = await canvasToBlob(canvas, format, Math.min(1, Math.max(0.01, quality)));
  canvas.width = 0;
  canvas.height = 0;
  return { blob: out, width, height };
}

export async function convertToPngBytes(blob: Blob): Promise<Uint8Array<ArrayBuffer>> {
  const src = await decodeBlob(blob);
  const w = sourceWidth(src);
  const h = sourceHeight(src);
  if (!w || !h) throw new Error('The image has no dimensions');
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')?.drawImage(src, 0, 0, w, h);
  releaseSource(src);
  const png = await canvasToBlob(canvas, 'image/png');
  canvas.width = 0;
  canvas.height = 0;
  return new Uint8Array(await png.arrayBuffer());
}
