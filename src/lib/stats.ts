import { compressImage } from './image';
import { entryDims, hasEdits, statsKey } from './entry';
import { bump, compKey, parseMaxEdge, pdfRenderKey, state } from './store';
import { friendlyError } from './util';
import type { EditableEntry, Stats } from './types';

let liveToken = 0;
let liveTimer: number | null = null;

export function scheduleLiveStats(): void {
  bump();
  if (liveTimer !== null) window.clearTimeout(liveTimer);
  liveTimer = window.setTimeout(() => { void runLiveStats(); }, 250);
}

export async function runLiveStats(): Promise<void> {
  liveToken += 1;
  const token = liveToken;
  if (!state.stage2) { bump(); return; }
  const maxEdge = parseMaxEdge();
  const format = state.compFormat;
  const quality = state.quality / 100;
  const rKey = pdfRenderKey();
  const key = compKey();
  for (;;) {
    if (token !== liveToken || !state.stage2) return;
    let target: { entry: EditableEntry; blob: Blob } | null = null;
    for (const it of state.items) {
      if (it.removed) continue;
      if (it.kind === 'image') {
        if (it.compress && !(it.stats && it.stats.key === statsKey(it, key))) {
          target = { entry: it, blob: it.blob };
          break;
        }
      } else if (it.kind === 'pdf') {
        if (!state.stage1 || it.rendering || it.renderedWith !== rKey) continue;
        for (const p of it.pages) {
          if (p.compress && !(p.stats && p.stats.key === statsKey(p, key))) {
            target = { entry: p, blob: p.blob };
            break;
          }
        }
        if (target) break;
      }
    }
    if (!target) { bump(); return; }
    let stats: Stats;
    const entryKey = statsKey(target.entry, key);
    try {
      const out = await compressImage(target.blob, {
        format, quality, maxEdge,
        rotation: target.entry.rotation,
        crop: target.entry.crop,
        filter: target.entry.filter || 'none',
        adjust: target.entry.adjust || null,
        baseEngine: target.entry.baseEngine || null
      });
      const kept = !hasEdits(target.entry) && out.blob.size >= target.blob.size;
      const base = entryDims(target.entry);
      stats = {
        key: entryKey,
        outSize: out.blob.size,
        kept,
        finalSize: kept ? target.blob.size : out.blob.size,
        width: kept ? base.width : out.width,
        height: kept ? base.height : out.height
      };
    } catch (err) {
      stats = { key: entryKey, error: friendlyError(err) };
    }
    if (token !== liveToken) return;
    target.entry.stats = stats;
    bump();
    await new Promise((r) => setTimeout(r, 0));
  }
}
