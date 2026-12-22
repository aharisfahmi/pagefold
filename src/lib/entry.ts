import { ADJUST_KEYS, resolveEngine } from './constants';
import { normRot } from './util';
import type { EditableEntry, Engine, Item, PdfItem } from './types';

export function entryEngine(entry: EditableEntry): Engine {
  return resolveEngine(entry.filter, entry.baseEngine);
}

export function hasEdits(entry: EditableEntry | null | undefined): boolean {
  return !!entry && (normRot(entry.rotation) !== 0 || !!entry.crop || (entry.filter || 'none') !== 'none');
}

export function entryDims(entry: { rotation: number; crop: EditableEntry['crop']; width: number; height: number }): { width: number; height: number } {
  const rot = normRot(entry.rotation);
  const rw = rot % 180 ? entry.height : entry.width;
  const rh = rot % 180 ? entry.width : entry.height;
  if (!entry.crop) return { width: rw, height: rh };
  return {
    width: Math.max(1, Math.round(entry.crop.w * rw)),
    height: Math.max(1, Math.round(entry.crop.h * rh))
  };
}

export function adjustKey(entry: EditableEntry): string {
  const a = entry.adjust || ({} as EditableEntry['adjust']);
  return ADJUST_KEYS.map((k) => Math.round(Number(a[k]) || 0)).join(',');
}

export function editKey(entry: EditableEntry): string {
  if (!hasEdits(entry)) return '0';
  const c = entry.crop;
  return normRot(entry.rotation) + '|' + (c ? [c.x, c.y, c.w, c.h].map((v) => v.toFixed(4)).join(',') : 'full') + '|' + (entry.filter || 'none') + '|' + (entry.baseEngine || '') + '|' + adjustKey(entry);
}

export function statsKey(entry: EditableEntry, compKey: string): string {
  return compKey + '|' + editKey(entry);
}

export function editedFormat(entry: EditableEntry, blobType: string): 'image/png' | 'image/jpeg' {
  return entryEngine(entry) === 'bw' || blobType === 'image/png' ? 'image/png' : 'image/jpeg';
}

export function isPdf(item: Item): item is PdfItem {
  return item.kind === 'pdf';
}

export function findEntryById(items: Item[], id: string): { entry: EditableEntry; isPage: boolean; parent: PdfItem | null; pageNum: number | null } | null {
  for (const item of items) {
    if (item.id === id) {
      return { entry: item as EditableEntry, isPage: false, parent: null, pageNum: null };
    }
    if (item.kind === 'pdf') {
      for (const p of item.pages) {
        if (p.id === id) return { entry: p, isPage: true, parent: item, pageNum: p.pageNum };
      }
    }
  }
  return null;
}

export function entryTitle(entry: EditableEntry, isPage: boolean, pageNum: number | null): string {
  if (isPage) return `PDF page ${pageNum}`;
  return `“${(entry as { name?: string }).name || 'image'}”`;
}


