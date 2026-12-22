import { useEffect, useRef } from 'react';
import { ADJUST_DEFS, FILTERS, resolveEngine } from '../lib/constants';
import {
  adjustTitleLabel, chooseAdjustPreset, closeAdjustEditor, getAdjustBase,
  resetAdjustEditor, setAdjustCompare, setAdjustValue
} from '../lib/adjustSession';
import { applyDocumentFilter } from '../lib/filters';
import { state, usePagefold } from '../lib/store';
import type { AdjustKey, AdjustSession } from '../lib/types';

function AdjustBody({ session }: { session: AdjustSession }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const slidersRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = slidersRef.current;
    if (!container) return;
    const onInput = (e: Event) => {
      const input = e.target as HTMLInputElement | null;
      if (!input || input.tagName !== 'INPUT') return;
      const key = input.dataset.adjust as AdjustKey | undefined;
      if (!key) return;
      setAdjustValue(key, Number(input.value));
    };
    container.addEventListener('input', onInput);
    return () => container.removeEventListener('input', onInput);
  }, []);

  useEffect(() => {
    document.body.classList.add('adjust-open');
    return () => document.body.classList.remove('adjust-open');
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!state.adjust) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAdjustEditor(false);
      } else if (e.key === 'Enter') {
        const t = e.target as HTMLElement | null;
        if (t && (t.tagName === 'SELECT' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'range'))) return;
        e.preventDefault();
        closeAdjustEditor(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* redraw preview (debounced while dragging sliders) */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const base = getAdjustBase();
      const canvas = canvasRef.current;
      const latest = state.adjust;
      if (!base || !canvas || !latest) return;
      canvas.width = base.width;
      canvas.height = base.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(base, 0, 0);
      if (!latest.showOriginal) {
        applyDocumentFilter(canvas, latest.filter, latest.adjust, latest.baseEngine);
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [session.filter, session.adjust, session.showOriginal, session.baseEngine, session.entryId]);

  const engine = resolveEngine(session.filter, session.baseEngine);

  return (
    <div className="adjust-modal" id="adjustModal" role="dialog" aria-modal="true" aria-labelledby="adjustTitle">
      <div className="adjust-backdrop" data-adjust-cancel onClick={() => closeAdjustEditor(false)} />
      <div className="adjust-dialog">
        <div className="adjust-head">
          <h2 id="adjustTitle">{adjustTitleLabel(session)}</h2>
          <div className="adjust-head-actions">
            <button
              type="button"
              className="btn-ghost"
              id="adjustCompare"
              title="Hold to see the unfiltered image"
              onPointerDown={(e) => { e.preventDefault(); setAdjustCompare(true); }}
              onPointerUp={() => setAdjustCompare(false)}
              onPointerLeave={() => setAdjustCompare(false)}
              onPointerCancel={() => setAdjustCompare(false)}
              onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setAdjustCompare(true); } }}
              onKeyUp={() => setAdjustCompare(false)}
              onBlur={() => setAdjustCompare(false)}
            >
              Hold to compare
            </button>
            <button type="button" className="icon-btn" id="adjustClose" title="Close" aria-label="Close" onClick={() => closeAdjustEditor(false)}>✕</button>
          </div>
        </div>
        <div className="adjust-body">
          <div className="adjust-preview">
            <canvas ref={canvasRef} id="adjustCanvas" aria-label="Filter preview" />
            <span className="adjust-compare-tag" id="adjustCompareTag" hidden={!session.showOriginal}>Original</span>
          </div>
          <div className="adjust-controls">
            <div className="preset-chips" id="adjustPresets" role="group" aria-label="Presets">
              {FILTERS.map((f) => (
                <button
                  type="button"
                  key={f.value}
                  className={'preset-chip' + (f.value === session.filter ? ' active' : '')}
                  data-preset={f.value}
                  onClick={() => chooseAdjustPreset(f.value)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="adjust-sliders" id="adjustSliders" ref={slidersRef}>
              {ADJUST_DEFS.map((def) => {
                const v = Math.round(Number(session.adjust[def.key]) || 0);
                const hidden = def.key === 'threshold' && engine !== 'bw';
                return (
                  <label className="adjust-row" data-adjust-row={def.key} key={def.key} hidden={hidden}>
                    <span>{def.label} <b data-adjust-val={def.key}>{v > 0 ? '+' + v : String(v)}</b></span>
                    <input
                      type="range"
                      min={def.min}
                      max={def.max}
                      step={def.step}
                      value={v}
                      data-adjust={def.key}
                      aria-label={def.label}
                      onChange={(e) => setAdjustValue(def.key, Number(e.target.value))}
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
        <div className="adjust-foot">
          <span className="muted small">Drag sliders to fine-tune · Esc cancels</span>
          <div className="adjust-foot-btns">
            <button type="button" className="btn-ghost" id="adjustReset" onClick={() => resetAdjustEditor()}>Reset</button>
            <button type="button" className="btn btn-secondary btn-small" id="adjustCancel" onClick={() => closeAdjustEditor(false)}>Cancel</button>
            <button type="button" className="btn btn-small" id="adjustApply" onClick={() => closeAdjustEditor(true)}>Apply</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdjustDialog() {
  const s = usePagefold();
  if (!s.adjust) return null;
  return <AdjustBody session={s.adjust} />;
}
