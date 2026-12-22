import { useEffect, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { CROP_MIN } from '../lib/constants';
import { applyAspectToRect, clampRect, normalizedCropRatio } from '../lib/crop';
import {
  closeCropEditor, cropTitleLabel, getCropSrc, resetCropEditor, rotateCropEditor,
  setCropAspect, setCropDisplay, setCropRect
} from '../lib/cropSession';
import { sourceHeight, sourceWidth } from '../lib/image';
import { state, usePagefold } from '../lib/store';
import { normRot } from '../lib/util';
import type { CropRect, CropSession } from '../lib/types';

interface DragState {
  mode: 'move' | 'resize';
  handle: string | null;
  startX: number;
  startY: number;
  orig: CropRect;
}

function rotatedSourceSize(rotation: number): { rw: number; rh: number } {
  const src = getCropSrc();
  if (!src) return { rw: 1, rh: 1 };
  const sw = sourceWidth(src);
  const sh = sourceHeight(src);
  const rot = normRot(rotation);
  return rot % 180 === 0 ? { rw: sw, rh: sh } : { rw: sh, rh: sw };
}

function CropBody({ session }: { session: CropSession }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);

  /* compute display size + react to window resize */
  useLayoutEffect(() => {
    const layout = () => {
      const ses = state.crop;
      const src = getCropSrc();
      if (!ses || !src) return;
      const { rw, rh } = rotatedSourceSize(ses.rotation);
      const maxW = Math.max(160, Math.min(window.innerWidth - 72, 860));
      const maxH = Math.max(140, Math.min(window.innerHeight - 290, 560));
      const scale = Math.min(maxW / rw, maxH / rh, 1.5);
      const dispW = Math.max(1, Math.round(rw * scale));
      const dispH = Math.max(1, Math.round(rh * scale));
      setCropDisplay(dispW, dispH);
    };
    layout();
    window.addEventListener('resize', layout);
    return () => window.removeEventListener('resize', layout);
  }, [session.entryId]);

  /* body scroll lock */
  useEffect(() => {
    document.body.classList.add('crop-open');
    return () => {
      document.body.classList.remove('crop-open');
      document.body.classList.remove('cropping');
    };
  }, []);

  /* Esc cancels, Enter applies (unless a select is focused) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!state.crop) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCropEditor(false);
      } else if (e.key === 'Enter' && (e.target as HTMLElement | null)?.tagName !== 'SELECT') {
        e.preventDefault();
        closeCropEditor(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* redraw the stage canvas when rotation or display size changes */
  useEffect(() => {
    const src = getCropSrc();
    const canvas = canvasRef.current;
    if (!src || !canvas || !session.dispW || !session.dispH) return;
    const sw = sourceWidth(src);
    const sh = sourceHeight(src);
    const rot = normRot(session.rotation);
    const rw = rot % 180 === 0 ? sw : sh;
    const dispW = session.dispW;
    const dispH = session.dispH;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(dispW * dpr);
    canvas.height = Math.round(dispH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, dispW, dispH);
    ctx.save();
    if (rot === 90) { ctx.translate(dispW, 0); ctx.rotate(Math.PI / 2); }
    else if (rot === 180) { ctx.translate(dispW, dispH); ctx.rotate(Math.PI); }
    else if (rot === 270) { ctx.translate(0, dispH); ctx.rotate(-Math.PI / 2); }
    const scale = dispW / rw;
    ctx.drawImage(src as CanvasImageSource, 0, 0, sw * scale, sh * scale);
    ctx.restore();
  }, [session.rotation, session.dispW, session.dispH, session.entryId]);

  const pointerPos = (ev: ReactPointerEvent) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: (ev.clientX - rect.left) / rect.width, y: (ev.clientY - rect.top) / rect.height };
  };

  const onPointerDown = (ev: ReactPointerEvent<HTMLDivElement>) => {
    const target = ev.target as HTMLElement;
    const handle = target.closest<HTMLElement>('[data-handle]');
    const inBox = target.closest('#cropBox');
    if (!handle && !inBox) return;
    ev.preventDefault();
    const pos = pointerPos(ev);
    dragRef.current = {
      mode: handle ? 'resize' : 'move',
      handle: handle ? handle.dataset.handle || null : null,
      startX: pos.x,
      startY: pos.y,
      orig: { ...session.rect }
    };
    document.body.classList.add('cropping');
    try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
  };

  const onPointerMove = (ev: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const ses = state.crop;
    if (!ses) return;
    const pos = pointerPos(ev);
    const dx = pos.x - drag.startX;
    const dy = pos.y - drag.startY;
    const o = drag.orig;
    const { rw, rh } = rotatedSourceSize(ses.rotation);
    const ratio = normalizedCropRatio(ses.aspect, rw, rh);
    let rect: CropRect;
    if (drag.mode === 'move') {
      rect = clampRect({ x: o.x + dx, y: o.y + dy, w: o.w, h: o.h });
    } else {
      const h = drag.handle || '';
      let x1 = o.x;
      let y1 = o.y;
      let x2 = o.x + o.w;
      let y2 = o.y + o.h;
      if (h.includes('w')) x1 = Math.min(o.x + o.w - CROP_MIN, Math.max(0, o.x + dx));
      if (h.includes('e')) x2 = Math.max(o.x + CROP_MIN, Math.min(1, o.x + o.w + dx));
      if (h.includes('n')) y1 = Math.min(o.y + o.h - CROP_MIN, Math.max(0, o.y + dy));
      if (h.includes('s')) y2 = Math.max(o.y + CROP_MIN, Math.min(1, o.y + o.h + dy));
      rect = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      if (ratio) rect = applyAspectToRect(rect, ratio, h.includes('w') || h.includes('n') ? 'nw' : 'se');
      rect = clampRect(rect);
    }
    setCropRect(rect);
  };

  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    document.body.classList.remove('cropping');
  };

  const { rw, rh } = rotatedSourceSize(session.rotation);
  const r = session.rect;
  const dimsText = `${Math.max(1, Math.round(r.w * rw))} × ${Math.max(1, Math.round(r.h * rh))} px`;

  return (
    <div className="crop-modal" id="cropModal" role="dialog" aria-modal="true" aria-labelledby="cropTitle">
      <div className="crop-backdrop" data-crop-cancel onClick={() => closeCropEditor(false)} />
      <div className="crop-dialog">
        <div className="crop-head">
          <h2 id="cropTitle">{cropTitleLabel(session)}</h2>
          <div className="crop-tools">
            <button type="button" className="icon-btn" id="cropRotL" title="Rotate left" aria-label="Rotate left" onClick={() => rotateCropEditor(-1)}>↺</button>
            <button type="button" className="icon-btn" id="cropRotR" title="Rotate right" aria-label="Rotate right" onClick={() => rotateCropEditor(1)}>↻</button>
            <label className="crop-aspect"><span>Aspect</span>
              <select id="cropAspect" value={session.aspect} onChange={(e) => setCropAspect(e.target.value as CropSession['aspect'])}>
                <option value="free">Free</option>
                <option value="orig">Original</option>
                <option value="1">1:1</option>
                <option value="a4">A4</option>
              </select>
            </label>
            <span className="muted small" id="cropDims">{dimsText}</span>
          </div>
        </div>
        <div className="crop-stage-wrap" id="cropStageWrap">
          <div
            className="crop-stage"
            id="cropStage"
            ref={stageRef}
            style={{ width: session.dispW + 'px', height: session.dispH + 'px' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <canvas
              ref={canvasRef}
              id="cropCanvas"
              style={{ width: session.dispW + 'px', height: session.dispH + 'px' }}
            />
            <div
              className="crop-box"
              id="cropBox"
              style={{
                left: r.x * session.dispW + 'px',
                top: r.y * session.dispH + 'px',
                width: Math.max(1, r.w * session.dispW) + 'px',
                height: Math.max(1, r.h * session.dispH) + 'px'
              }}
            >
              <span className="crop-grid" />
              {['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => (
                <span key={h} className="crop-handle" data-handle={h} />
              ))}
            </div>
          </div>
        </div>
        <div className="crop-foot">
          <span className="muted small">Drag inside to move, handles to resize · Esc cancels</span>
          <div className="crop-foot-btns">
            <button type="button" className="btn-ghost" id="cropReset" onClick={() => resetCropEditor()}>Reset</button>
            <button type="button" className="btn btn-secondary btn-small" id="cropCancel" onClick={() => closeCropEditor(false)}>Cancel</button>
            <button type="button" className="btn btn-small" id="cropApply" onClick={() => closeCropEditor(true)}>Apply</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CropDialog() {
  const s = usePagefold();
  if (!s.crop) return null;
  return <CropBody session={s.crop} />;
}
