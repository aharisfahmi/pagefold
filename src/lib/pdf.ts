import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument } from 'pdf-lib';
import { canvasToBlob, convertToPngBytes } from './image';
import { friendlyError } from './util';

GlobalWorkerOptions.workerSrc = workerSrc;

const ASSET_BASE = `${import.meta.env.BASE_URL}pdfjs/`;

export type PdfJsDocument = PDFDocumentProxy;

export async function openPdf(bytes: Uint8Array): Promise<PdfJsDocument> {
  const task = getDocument({
    data: bytes.slice(),
    cMapUrl: ASSET_BASE + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: ASSET_BASE + 'standard_fonts/',
    wasmUrl: ASSET_BASE + 'wasm/',
    iccUrl: ASSET_BASE + 'iccs/'
  });
  return await task.promise;
}

export async function renderPdfPage(pdf: PdfJsDocument, pageNum: number, dpi: number, format: string): Promise<{ blob: Blob; width: number; height: number }> {
  const page = await pdf.getPage(pageNum);
  try {
    const base = page.getViewport({ scale: 1 });
    let scale = dpi / 72;
    const MAX_SIDE = 12000;
    const longSide = Math.max(base.width, base.height) * scale;
    if (longSide > MAX_SIDE) scale *= MAX_SIDE / longSide;
    const viewport = page.getViewport({ scale });
    const w = Math.max(1, Math.floor(viewport.width));
    const h = Math.max(1, Math.floor(viewport.height));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Could not create a canvas context');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const blob = await canvasToBlob(canvas, format, 0.92);
    canvas.width = 0;
    canvas.height = 0;
    return { blob, width: w, height: h };
  } finally {
    if (typeof page.cleanup === 'function') {
      try { page.cleanup(); } catch { /* ignore */ }
    }
  }
}

export interface PageSettings {
  pageSize: 'fit' | 'a4' | 'letter';
  orientation: 'auto' | 'portrait' | 'landscape';
  fitMode: 'contain' | 'cover';
  marginMm: number;
  autoLandscape: boolean;
}

export interface Layout {
  pageW: number;
  pageH: number;
  x: number;
  y: number;
  w: number;
  h: number;
  clip: boolean;
}

export function computeLayout(iw: number, ih: number, settings: PageSettings): Layout {
  const SIZES: Record<string, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };
  const marginMm = Number.isFinite(settings.marginMm) ? Math.max(0, settings.marginMm) : 0;
  const m = marginMm * 72 / 25.4;

  if (settings.pageSize === 'fit') {
    const scale = 72 / 96;
    const w = iw * scale;
    const h = ih * scale;
    return { pageW: w + 2 * m, pageH: h + 2 * m, x: m, y: m, w, h, clip: false };
  }

  let pw: number;
  let ph: number;
  [pw, ph] = SIZES[settings.pageSize] || SIZES.a4;
  if (settings.orientation === 'landscape') {
    [pw, ph] = [ph, pw];
  } else if (settings.orientation === 'auto') {
    if (settings.autoLandscape && iw > ih) {
      const t = pw;
      pw = ph;
      ph = t;
    }
  }

  const mm = Math.min(m, pw * 0.25, ph * 0.25);
  const boxW = Math.max(1, pw - 2 * mm);
  const boxH = Math.max(1, ph - 2 * mm);

  if (settings.fitMode === 'cover') {
    return { pageW: pw, pageH: ph, x: mm, y: mm, w: boxW, h: boxH, clip: true };
  }

  const scale = Math.min(boxW / iw, boxH / ih);
  const w = iw * scale;
  const h = ih * scale;
  return { pageW: pw, pageH: ph, x: (pw - w) / 2, y: (ph - h) / 2, w, h, clip: false };
}

export type PdfPart =
  | { kind: 'pdf'; name: string; bytes: Uint8Array }
  | { kind: 'image'; name: string; blob: Blob; width: number; height: number };

export async function buildPdf(parts: PdfPart[], settings: PageSettings, title = 'result'): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  let added = 0;
  for (const part of parts) {
    if (part.kind === 'pdf') {
      try {
        const src = await PDFDocument.load(part.bytes, { ignoreEncryption: true, updateMetadata: false });
        const copied = await out.copyPages(src, src.getPageIndices());
        for (const p of copied) { out.addPage(p); added += 1; }
      } catch (err) {
        throw new Error(`Could not merge PDF “${part.name}”: ${friendlyError(err)}`);
      }
    } else {
      let bytes = new Uint8Array(await part.blob.arrayBuffer());
      let type = part.blob.type || '';
      if (type !== 'image/jpeg' && type !== 'image/png') {
        bytes = await convertToPngBytes(part.blob);
        type = 'image/png';
      }
      const buf = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(buf).set(bytes);
      const embedBytes = new Uint8Array(buf);
      let img;
      try {
        img = type === 'image/jpeg' ? await out.embedJpg(embedBytes) : await out.embedPng(embedBytes);
      } catch (err) {
        throw new Error(`Could not embed image “${part.name}”: ${friendlyError(err)}`);
      }
      const layout = computeLayout(img.width, img.height, settings);
      const page = out.addPage([layout.pageW, layout.pageH]);
      page.drawImage(img, {
        x: layout.x,
        y: layout.y,
        width: layout.w,
        height: layout.h
      });
      added += 1;
    }
  }
  if (!added) throw new Error('The output PDF would have no pages.');
  out.setTitle(title || 'result');
  out.setProducer('PDF ⇄ Image Studio');
  out.setCreator('PDF ⇄ Image Studio');
  return await out.save();
}
