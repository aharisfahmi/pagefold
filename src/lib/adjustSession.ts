import { DEFAULT_ADJUST, FILTER_PREVIEW_EDGE, defaultAdjust, presetById, resolveEngine } from './constants';
import { findEntryById } from './entry';
import { refreshEntryPreview } from './edits';
import { renderBaseCanvas } from './image';
import { scheduleLiveStats } from './stats';
import { bump, clearOutputs, state, toast } from './store';
import { friendlyError } from './util';
import type { AdjustKey, EditableEntry, Engine, FilterValue } from './types';

let adjustBase: HTMLCanvasElement | null = null;

export function getAdjustBase(): HTMLCanvasElement | null {
  return adjustBase;
}

export function adjustTitleLabel(session: { isPage: boolean; label: string }): string {
  return `Filter & adjustments — ${session.isPage ? 'PDF page ' + session.label : session.label}`;
}

export async function openAdjustEditor(id: string): Promise<void> {
  const found = findEntryById(state.items, id);
  if (!found) return;
  const entry = found.entry as EditableEntry & { blob: Blob };
  try {
    const base = await renderBaseCanvas(entry.blob, {
      rotation: entry.rotation,
      crop: entry.crop,
      maxEdge: FILTER_PREVIEW_EDGE
    });
    if (adjustBase) { adjustBase.width = 0; adjustBase.height = 0; }
    adjustBase = base;
  } catch (err) {
    toast('Could not open the filter editor: ' + friendlyError(err));
    return;
  }
  state.adjust = {
    entryId: id,
    isPage: found.isPage,
    label: found.isPage ? String(found.pageNum) : `“${entry.name || 'image'}”`,
    filter: (entry.filter || 'none') as FilterValue,
    baseEngine: (entry.baseEngine || 'none') as Engine,
    adjust: { ...DEFAULT_ADJUST, ...(entry.adjust || {}) },
    showOriginal: false
  };
  bump();
}

export function chooseAdjustPreset(value: FilterValue): void {
  const session = state.adjust;
  if (!session) return;
  const preset = presetById(value);
  if (preset.value === 'custom') {
    session.baseEngine = resolveEngine(session.filter, session.baseEngine);
    session.adjust = { ...DEFAULT_ADJUST, ...session.adjust };
  } else {
    session.baseEngine = preset.engine;
    session.adjust = defaultAdjust(preset);
  }
  session.filter = preset.value;
  bump();
}

export function setAdjustValue(key: AdjustKey, value: number): void {
  const session = state.adjust;
  if (!session) return;
  const v = Math.round(Number(value) || 0);
  session.adjust = { ...session.adjust, [key]: v };
  if (session.filter !== 'custom') {
    session.baseEngine = resolveEngine(session.filter, session.baseEngine);
    session.filter = 'custom';
  }
  bump();
}

export function setAdjustCompare(on: boolean): void {
  const session = state.adjust;
  if (!session) return;
  if (session.showOriginal === on) return;
  session.showOriginal = on;
  bump();
}

export function resetAdjustEditor(): void {
  const session = state.adjust;
  if (!session) return;
  session.filter = 'none';
  session.baseEngine = 'none';
  session.adjust = { ...DEFAULT_ADJUST };
  session.showOriginal = false;
  bump();
}

export function closeAdjustEditor(apply: boolean): void {
  const session = state.adjust;
  if (!session) return;
  if (apply) {
    const found = findEntryById(state.items, session.entryId);
    if (found) {
      const entry = found.entry as EditableEntry & { blob: Blob };
      entry.filter = session.filter;
      entry.baseEngine = session.baseEngine;
      entry.adjust = { ...session.adjust };
      if (entry.filter === 'none') {
        entry.baseEngine = 'none';
        entry.adjust = { ...DEFAULT_ADJUST };
      }
      entry.stats = null;
      clearOutputs();
      void refreshEntryPreview(entry);
      scheduleLiveStats();
    }
  }
  if (adjustBase) { adjustBase.width = 0; adjustBase.height = 0; }
  adjustBase = null;
  state.adjust = null;
  bump();
}
