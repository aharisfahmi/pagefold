import { PDFDocument } from 'pdf-lib';
import { DEFAULT_ADJUST, presetById, defaultAdjust, resolveEngine } from './constants';
import { getImageDims } from './image';
import { refreshEntryPreview } from './edits';
import { requestAllRenders } from './rendering';
import { scheduleLiveStats } from './stats';
import { bump, clearOutputs, state, toast } from './store';
import { mimeFromName, uid, friendlyError } from './util';
import type { EditableEntry, FilterValue, ImageItem, PdfItem } from './types';

export async function addFiles(fileList: FileList | File[]): Promise<void> {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  let added = 0;
  for (const file of files) {
    const name = file.name || 'file';
    const lower = name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    const mime = mimeFromName(lower);
    const isImage = /^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type) || !!mime;
    if (!isPdf && !isImage) {
      toast(`Unsupported file skipped: ${name}`);
      continue;
    }
    if (isPdf) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
        const pageCount = doc.getPageCount();
        if (!pageCount) throw new Error('The PDF has no pages');
        const item: PdfItem = {
          id: uid('i'),
          kind: 'pdf',
          name,
          bytes,
          size: bytes.length,
          pageCount,
          pages: [],
          renderedWith: null,
          renderPromise: null,
          error: null,
          failedKey: null,
          rendering: false,
          removed: false
        };
        state.items.push(item);
        added += 1;
      } catch (err) {
        toast(`Could not read PDF “${name}”: ${friendlyError(err)}`);
      }
    } else {
      try {
        const type = file.type || mime;
        const blob = file.type ? file : file.slice(0, file.size, type);
        const dims = await getImageDims(blob);
        const item: ImageItem = {
          id: uid('i'),
          kind: 'image',
          name,
          blob,
          size: blob.size,
          type,
          origType: type,
          width: dims.width,
          height: dims.height,
          url: URL.createObjectURL(blob),
          compress: true,
          rotation: 0,
          crop: null,
          filter: 'none',
          baseEngine: 'none',
          adjust: { ...DEFAULT_ADJUST },
          previewUrl: null,
          previewToken: 0,
          stats: null,
          removed: false
        };
        state.items.push(item);
        added += 1;
      } catch (err) {
        toast(`Could not read image “${name}”: ${friendlyError(err)}`);
      }
    }
  }
  if (!added) return;
  clearOutputs();
  bump();
  requestAllRenders();
  scheduleLiveStats();
}

function revokeItemUrls(item: ImageItem | PdfItem): void {
  item.removed = true;
  if (item.kind === 'image') {
    try { URL.revokeObjectURL(item.url); } catch { /* ignore */ }
    try { if (item.previewUrl) URL.revokeObjectURL(item.previewUrl); } catch { /* ignore */ }
  }
  if (item.kind === 'pdf') {
    for (const p of item.pages) {
      try { URL.revokeObjectURL(p.url); } catch { /* ignore */ }
      try { if (p.previewUrl) URL.revokeObjectURL(p.previewUrl); } catch { /* ignore */ }
    }
  }
}

export function clearAll(): void {
  if (state.busy) return;
  for (const item of state.items) revokeItemUrls(item);
  state.items = [];
  clearOutputs();
  state.progress = null;
  bump();
}

export function removeItem(id: string): void {
  const idx = state.items.findIndex((it) => it.id === id);
  if (idx < 0) return;
  revokeItemUrls(state.items[idx]);
  state.items.splice(idx, 1);
  clearOutputs();
  bump();
  scheduleLiveStats();
}

export function moveItem(id: string, dir: number): void {
  const idx = state.items.findIndex((it) => it.id === id);
  if (idx < 0) return;
  const target = idx + dir;
  if (target < 0 || target >= state.items.length) return;
  const tmp = state.items[idx];
  state.items[idx] = state.items[target];
  state.items[target] = tmp;
  clearOutputs();
  bump();
}

export function movePage(itemId: string, pageId: string, dir: number): void {
  const item = state.items.find((it) => it.id === itemId);
  if (!item || item.kind !== 'pdf' || !Array.isArray(item.pages)) return;
  const idx = item.pages.findIndex((p) => p.id === pageId);
  const target = idx + dir;
  if (idx < 0 || target < 0 || target >= item.pages.length) return;
  const [page] = item.pages.splice(idx, 1);
  item.pages.splice(target, 0, page);
  clearOutputs();
  bump();
}

export function movePageTo(itemId: string, pageId: string, targetId: string, after: boolean): void {
  const item = state.items.find((it) => it.id === itemId);
  if (!item || item.kind !== 'pdf') return;
  const from = item.pages.findIndex((p) => p.id === pageId);
  let to = item.pages.findIndex((p) => p.id === targetId);
  if (from < 0 || to < 0 || from === to) return;
  const [page] = item.pages.splice(from, 1);
  if (from < to) to -= 1;
  if (after) to += 1;
  item.pages.splice(to, 0, page);
  clearOutputs();
  bump();
}

export function moveItemTo(id: string, targetId: string, after: boolean): void {
  const from = state.items.findIndex((it) => it.id === id);
  let to = state.items.findIndex((it) => it.id === targetId);
  if (from < 0 || to < 0 || from === to) return;
  const [item] = state.items.splice(from, 1);
  if (from < to) to -= 1;
  if (after) to += 1;
  state.items.splice(to, 0, item);
  clearOutputs();
  bump();
}

export function setAllCompress(value: boolean): void {
  for (const it of state.items) {
    if (it.kind === 'image') it.compress = value;
    else if (it.kind === 'pdf' && it.pages) it.pages.forEach((p) => { p.compress = value; });
  }
  clearOutputs();
  bump();
  scheduleLiveStats();
}

export function setCompress(id: string, value: boolean): void {
  for (const it of state.items) {
    if (it.id === id) {
      if (it.kind === 'image') {
        it.compress = value;
        it.stats = null;
        clearOutputs();
        scheduleLiveStats();
      }
      return;
    }
    if (it.kind === 'pdf') {
      const p = it.pages.find((pg) => pg.id === id);
      if (p) {
        p.compress = value;
        p.stats = null;
        clearOutputs();
        scheduleLiveStats();
        return;
      }
    }
  }
}

export function selectFilter(id: string, value: FilterValue): void {
  for (const it of state.items) {
    let entry: (EditableEntry & { blob: Blob }) | null = null;
    if (it.id === id && it.kind === 'image') entry = it;
    else if (it.kind === 'pdf') entry = it.pages.find((pg) => pg.id === id) || null;
    if (!entry) continue;
    const preset = presetById(value);
    if (preset.value === 'custom') {
      entry.baseEngine = resolveEngine(entry.filter, entry.baseEngine);
      entry.adjust = { ...DEFAULT_ADJUST, ...(entry.adjust || {}) };
    } else {
      entry.baseEngine = preset.engine;
      entry.adjust = defaultAdjust(preset);
    }
    entry.filter = preset.value;
    entry.stats = null;
    clearOutputs();
    refreshEntryPreview(entry);
    scheduleLiveStats();
    return;
  }
}
