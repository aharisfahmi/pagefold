import { CARD_PREVIEW_EDGE, DEFAULT_ADJUST } from './constants';
import { editedFormat, findEntryById, hasEdits } from './entry';
import { compressImage } from './image';
import { scheduleLiveStats } from './stats';
import { bump, clearOutputs, state } from './store';
import { normRot } from './util';
import { rotateRect } from './crop';
import type { EditableEntry } from './types';

export function revokePreview(entry: EditableEntry): void {
  if (entry && entry.previewUrl) {
    try { URL.revokeObjectURL(entry.previewUrl); } catch { /* ignore */ }
    entry.previewUrl = null;
  }
}

export async function refreshEntryPreview(entry: (EditableEntry & { blob: Blob }) | null): Promise<void> {
  if (!entry) return;
  entry.previewToken = (entry.previewToken || 0) + 1;
  const token = entry.previewToken;
  revokePreview(entry);
  if (!hasEdits(entry)) { bump(); return; }
  try {
    const filter = entry.filter || 'none';
    const out = await compressImage(entry.blob, {
      format: editedFormat(entry, entry.blob.type),
      quality: 0.92,
      maxEdge: filter === 'none' ? 0 : CARD_PREVIEW_EDGE,
      rotation: entry.rotation,
      crop: entry.crop,
      filter,
      adjust: entry.adjust || null,
      baseEngine: entry.baseEngine || null
    });
    if (token !== entry.previewToken) return;
    entry.previewUrl = URL.createObjectURL(out.blob);
  } catch (err) {
    console.error('Preview failed:', err);
  }
  if (token === entry.previewToken) bump();
}

export function rotateEntry(id: string, dir: number): void {
  const found = findEntryById(state.items, id);
  if (!found) return;
  const e = found.entry as EditableEntry & { blob: Blob };
  e.rotation = normRot(normRot(e.rotation) + dir * 90);
  if (e.crop) e.crop = rotateRect(e.crop, dir);
  e.stats = null;
  clearOutputs();
  void refreshEntryPreview(e);
  scheduleLiveStats();
}

export function resetEntry(id: string): void {
  const found = findEntryById(state.items, id);
  if (!found) return;
  const e = found.entry;
  e.rotation = 0;
  e.crop = null;
  e.filter = 'none';
  e.baseEngine = 'none';
  e.adjust = { ...DEFAULT_ADJUST };
  e.stats = null;
  revokePreview(e);
  clearOutputs();
  bump();
  scheduleLiveStats();
}
