import { DEFAULT_ADJUST } from './constants';
import { hasEdits, statsKey } from './entry';
import { refreshEntryPreview } from './edits';
import { openPdf, renderPdfPage } from './pdf';
import { scheduleLiveStats } from './stats';
import { bump, compKey, hideProgress, pdfRenderKey, parseRenderKey, showProgress, state } from './store';
import { friendlyError, normRot, uid } from './util';
import type { Engine, FilterValue, PdfItem, PdfPage } from './types';

let renderChain: Promise<void> = Promise.resolve();

export function requestRenderPdf(item: PdfItem): Promise<void> | null {
  if (!state.stage1 || item.removed || item.kind !== 'pdf') return null;
  const key = pdfRenderKey();
  if (item.renderedWith === key) return null;
  if (item.error && item.failedKey === key) return null;
  if (item.renderPromise) return item.renderPromise;

  const job: Promise<void> = renderChain.then(() => {
    if (item.removed || !state.stage1) return;
    const k = pdfRenderKey();
    if (item.renderedWith === k) return;
    if (item.error && item.failedKey === k) return;
    return renderPdfPages(item, k);
  });
  renderChain = job.catch(() => {});

  const wrapped: Promise<void> = job.catch(() => {}).finally(() => {
    if (item.renderPromise === wrapped) item.renderPromise = null;
    if (!item.removed && state.stage1 && item.renderedWith !== pdfRenderKey() && !(item.error && item.failedKey === pdfRenderKey())) {
      requestRenderPdf(item);
    } else {
      bump();
    }
  });
  item.renderPromise = wrapped;
  bump();
  return wrapped;
}

export function requestAllRenders(): void {
  if (!state.stage1) return;
  for (const it of state.items) {
    if (it.kind === 'pdf') requestRenderPdf(it);
  }
}

async function renderPdfPages(item: PdfItem, key: string): Promise<void> {
  const { dpi, format } = parseRenderKey(key);
  item.rendering = true;
  state.renderingCount += 1;
  if (!state.busy || state.runPhase === 'render') showProgress(`Rendering “${item.name}”…`, null);
  bump();
  let pdf = null;
  let ok = false;
  try {
    pdf = await openPdf(item.bytes);
    const pages: PdfPage[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      if (item.removed || !state.stage1 || pdfRenderKey() !== key) break;
      if (!state.busy || state.runPhase === 'render') {
        showProgress(`Rendering “${item.name}” — page ${n} of ${pdf.numPages}`, Math.round(((n - 1) / pdf.numPages) * 100));
      }
      const rendered = await renderPdfPage(pdf, n, dpi, format);
      const prev = item.pages.find((p) => p.pageNum === n);
      const url = URL.createObjectURL(rendered.blob);
      pages.push({
        id: prev ? prev.id : uid('p'),
        pageNum: n,
        blob: rendered.blob,
        size: rendered.blob.size,
        width: rendered.width,
        height: rendered.height,
        url,
        compress: prev ? prev.compress : true,
        rotation: prev ? normRot(prev.rotation) : 0,
        crop: prev && prev.crop ? { ...prev.crop } : null,
        filter: prev ? ((prev.filter || 'none') as FilterValue) : 'none',
        baseEngine: prev ? ((prev.baseEngine || 'none') as Engine) : 'none',
        adjust: prev && prev.adjust ? { ...DEFAULT_ADJUST, ...prev.adjust } : { ...DEFAULT_ADJUST },
        previewUrl: null,
        previewToken: 0,
        stats: prev && prev.stats && prev.stats.key === statsKey(prev, compKey()) ? prev.stats : null
      });
    }
    const stillValid = !item.removed && state.stage1 && pdfRenderKey() === key && pages.length === pdf.numPages;
    if (stillValid) {
      for (const p of item.pages) {
        try { URL.revokeObjectURL(p.url); } catch { /* ignore */ }
        try { if (p.previewUrl) URL.revokeObjectURL(p.previewUrl); } catch { /* ignore */ }
      }
      if (item.pages.length === pages.length) {
        const byNum = new Map(pages.map((p) => [p.pageNum, p]));
        const ordered = item.pages.map((p) => byNum.get(p.pageNum)).filter((p): p is PdfPage => !!p);
        item.pages = ordered.length === pages.length ? ordered : pages;
      } else {
        item.pages = pages;
      }
      item.renderedWith = key;
      item.error = null;
      item.failedKey = null;
      ok = true;
      for (const p of item.pages) {
        if (hasEdits(p)) void refreshEntryPreview(p);
      }
    } else {
      for (const p of pages) {
        try { URL.revokeObjectURL(p.url); } catch { /* ignore */ }
      }
    }
  } catch (err) {
    if (!item.removed) {
      item.error = friendlyError(err);
      item.failedKey = key;
    }
    console.error('PDF render failed:', err);
  } finally {
    try { if (pdf) await (pdf as unknown as { destroy?: () => Promise<void> }).destroy?.(); } catch { /* ignore */ }
    item.rendering = false;
    state.renderingCount -= 1;
    void ok;
    bump();
    if (!state.busy && state.renderingCount === 0) hideProgress();
    scheduleLiveStats();
  }
}

export async function ensureAllRendered(): Promise<void> {
  if (!state.stage1) return;
  for (;;) {
    if (!state.stage1) return;
    const key = pdfRenderKey();
    const stale = state.items.filter((it): it is PdfItem =>
      it.kind === 'pdf' && !it.removed && it.renderedWith !== key && !(it.error && it.failedKey === key)
    );
    if (!stale.length) break;
    for (const it of stale) requestRenderPdf(it);
    await Promise.all(stale.map((it) => it.renderPromise).filter(Boolean));
    await renderChain;
  }
}
