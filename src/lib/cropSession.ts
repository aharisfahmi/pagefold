import { applyAspectToRect, normalizedCropRatio, rotateRect } from './crop';
import { findEntryById } from './entry';
import { refreshEntryPreview } from './edits';
import { decodeBlob, releaseSource, sourceHeight, sourceWidth, type Source } from './image';
import { scheduleLiveStats } from './stats';
import { bump, clearOutputs, state, toast } from './store';
import { friendlyError, normRot } from './util';
import type { CropRect, EditableEntry } from './types';

let cropSrc: Source | null = null;

export function getCropSrc(): Source | null {
  return cropSrc;
}

export function cropTitleLabel(session: { isPage: boolean; label: string }): string {
  return session.isPage ? `Crop PDF page ${session.label}` : `Crop ${session.label}`;
}

export async function openCropEditor(id: string): Promise<void> {
  const found = findEntryById(state.items, id);
  if (!found) return;
  const blob = (found.entry as EditableEntry & { blob: Blob }).blob;
  let src: Source;
  try {
    src = await decodeBlob(blob);
  } catch (err) {
    toast('Could not open the crop editor: ' + friendlyError(err));
    return;
  }
  if (cropSrc) releaseSource(cropSrc);
  cropSrc = src;
  state.crop = {
    entryId: id,
    isPage: found.isPage,
    label: found.isPage ? String(found.pageNum) : `“${found.entry.name || 'image'}”`,
    rotation: normRot(found.entry.rotation),
    rect: found.entry.crop ? { ...found.entry.crop } : { x: 0, y: 0, w: 1, h: 1 },
    aspect: 'free',
    dispW: Math.round(sourceWidth(src)),
    dispH: Math.round(sourceHeight(src))
  };
  bump();
}

export function closeCropEditor(apply: boolean): void {
  const session = state.crop;
  if (!session) return;
  if (apply) {
    const found = findEntryById(state.items, session.entryId);
    if (found) {
      const entry = found.entry as EditableEntry & { blob: Blob };
      const r = session.rect;
      entry.rotation = normRot(session.rotation);
      entry.crop = (r.x <= 0.002 && r.y <= 0.002 && r.w >= 0.996 && r.h >= 0.996)
        ? null
        : { x: r.x, y: r.y, w: r.w, h: r.h };
      entry.stats = null;
      clearOutputs();
      void refreshEntryPreview(entry);
      scheduleLiveStats();
    }
  }
  if (cropSrc) releaseSource(cropSrc);
  cropSrc = null;
  state.crop = null;
  bump();
}

export function setCropRect(rect: CropRect): void {
  if (!state.crop) return;
  state.crop.rect = rect;
  bump();
}

export function setCropRotation(rotation: number): void {
  if (!state.crop) return;
  state.crop.rotation = normRot(rotation);
  bump();
}

export function rotateCropEditor(dir: number): void {
  const session = state.crop;
  if (!session) return;
  session.rotation = normRot(session.rotation + dir * 90);
  session.rect = rotateRect(session.rect, dir);
  bump();
}

export function setCropAspect(aspect: 'free' | 'orig' | '1' | 'a4'): void {
  const session = state.crop;
  if (!session || !cropSrc) return;
  session.aspect = aspect;
  const sw = sourceWidth(cropSrc);
  const sh = sourceHeight(cropSrc);
  const rot = normRot(session.rotation);
  const rw = rot % 180 === 0 ? sw : sh;
  const rh = rot % 180 === 0 ? sh : sw;
  const ratio = normalizedCropRatio(aspect, rw, rh);
  if (ratio) session.rect = applyAspectToRect(session.rect, ratio, 'se');
  bump();
}

export function resetCropEditor(): void {
  const session = state.crop;
  if (!session) return;
  session.rect = { x: 0, y: 0, w: 1, h: 1 };
  session.rotation = 0;
  session.aspect = 'free';
  bump();
}

export function setCropDisplay(dispW: number, dispH: number): void {
  const session = state.crop;
  if (!session) return;
  if (session.dispW === dispW && session.dispH === dispH) return;
  session.dispW = dispW;
  session.dispH = dispH;
  bump();
}
