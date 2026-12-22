import { useSyncExternalStore } from 'react';
import type { PagefoldState, ToastMessage } from './types';

export const state: PagefoldState = {
  items: [],
  stage1: true,
  renderDpi: 150,
  renderFormat: 'image/jpeg',
  stage2: true,
  compFormat: 'image/jpeg',
  quality: 75,
  maxEdge: '',
  stage3: true,
  pageSize: 'fit',
  orientation: 'auto',
  fitMode: 'contain',
  marginMm: 0,
  autoLandscape: true,
  pdfName: 'result',
  busy: false,
  runPhase: null,
  renderingCount: 0,
  outputs: [],
  outputsInfo: null,
  progress: null,
  toasts: [],
  banner: null,
  libsReady: true,
  crop: null,
  adjust: null,
  dragover: false
};

let version = 0;
const listeners = new Set<() => void>();

export function bump(): void {
  version += 1;
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function getVersion(): number {
  return version;
}

export function usePagefold(): PagefoldState {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return state;
}

let toastId = 0;
const toastTimers = new Map<number, number>();

export function toast(message: string, kind: 'err' | 'ok' = 'err'): void {
  toastId += 1;
  const item: ToastMessage = { id: toastId, kind, text: message };
  state.toasts.push(item);
  while (state.toasts.length > 5) {
    const removed = state.toasts.shift();
    if (removed) {
      const t = toastTimers.get(removed.id);
      if (t !== undefined) window.clearTimeout(t);
      toastTimers.delete(removed.id);
    }
  }
  const timer = window.setTimeout(() => {
    state.toasts = state.toasts.filter((t) => t.id !== item.id);
    toastTimers.delete(item.id);
    bump();
  }, 6000);
  toastTimers.set(item.id, timer);
  bump();
}

export function showBanner(message: string): void {
  state.banner = message;
  bump();
}

export function clearOutputs(): void {
  for (const o of state.outputs) {
    if (o.url) {
      try { URL.revokeObjectURL(o.url); } catch { /* ignore */ }
    }
  }
  state.outputs = [];
  state.outputsInfo = null;
  bump();
}

export function compKey(): string {
  return state.compFormat + '|' + state.quality + '|' + parseMaxEdge();
}

export function pdfRenderKey(): string {
  return state.renderDpi + '|' + state.renderFormat;
}

export function parseRenderKey(key: string): { dpi: number; format: 'image/jpeg' | 'image/png' } {
  const parts = String(key).split('|');
  return { dpi: Number(parts[0]) || 150, format: parts[1] === 'image/png' ? 'image/png' : 'image/jpeg' };
}

export function parseMaxEdge(): number {
  const n = parseInt(String(state.maxEdge).trim(), 10);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(16, n);
}

export function showProgress(text: string, pct: number | null): void {
  state.progress = { text, pct };
  bump();
}

export function hideProgress(): void {
  state.progress = null;
  bump();
}
