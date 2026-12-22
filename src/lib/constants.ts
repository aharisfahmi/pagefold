import type { Adjust, AdjustKey, Engine, FilterValue } from './types';

export const DEFAULT_ADJUST: Adjust = {
  brightness: 0, contrast: 0, saturation: 0, sharpness: 0, warmth: 0, threshold: 0
};

export const ADJUST_KEYS: AdjustKey[] = [
  'brightness', 'contrast', 'saturation', 'sharpness', 'warmth', 'threshold'
];

export interface Preset {
  value: FilterValue;
  label: string;
  engine: Engine;
  badge: string;
  adjust: Partial<Adjust>;
}

export const FILTERS: Preset[] = [
  { value: 'none', label: 'None', engine: 'none', badge: '', adjust: {} },
  { value: 'auto', label: 'Auto document', engine: 'color', badge: 'Auto', adjust: { brightness: 2, contrast: 18, saturation: 8, sharpness: 25 } },
  { value: 'doc-white', label: 'Document white', engine: 'scan', badge: 'Doc white', adjust: { brightness: 4, contrast: 10, sharpness: 18 } },
  { value: 'bw', label: 'Document B&W', engine: 'bw', badge: 'B&W', adjust: {} },
  { value: 'gray', label: 'Grayscale', engine: 'gray', badge: 'Grayscale', adjust: {} },
  { value: 'high', label: 'High contrast', engine: 'none', badge: 'Contrast', adjust: { contrast: 55, brightness: 2 } },
  { value: 'ink', label: 'Ink saver', engine: 'none', badge: 'Ink saver', adjust: { brightness: 26, contrast: -18 } },
  { value: 'warm', label: 'Warm paper', engine: 'sepia', badge: 'Warm', adjust: { brightness: 2, warmth: 6 } },
  { value: 'faded', label: 'Faded paper', engine: 'none', badge: 'Faded', adjust: { brightness: 8, contrast: -30, saturation: -30, warmth: 14 } },
  { value: 'cool', label: 'Cool scan', engine: 'scan', badge: 'Cool', adjust: { brightness: -6, contrast: 4, warmth: -26 } },
  { value: 'blueprint', label: 'Blueprint', engine: 'blueprint', badge: 'Blueprint', adjust: { contrast: 8 } },
  { value: 'pencil', label: 'Pencil sketch', engine: 'pencil', badge: 'Pencil', adjust: { contrast: 10 } },
  { value: 'custom', label: 'Custom', engine: 'none', badge: 'Custom', adjust: {} }
];

export function presetById(value: string): Preset {
  return FILTERS.find((x) => x.value === value) ?? FILTERS[0];
}

export function defaultAdjust(preset?: Preset | null): Adjust {
  return { ...DEFAULT_ADJUST, ...(preset?.adjust ?? {}) };
}

export function filterLabel(value: string): string {
  return presetById(value).label;
}

export function filterBadgeLabel(value: string): string {
  return presetById(value).badge;
}

export function resolveEngine(filter: FilterValue | undefined, baseEngine: Engine | undefined): Engine {
  if (!filter || filter === 'none') return 'none';
  if (filter === 'custom') return baseEngine || 'none';
  return presetById(filter).engine;
}

export const ADJUST_DEFS: Array<{ key: AdjustKey; label: string; min: number; max: number; step: number }> = [
  { key: 'brightness', label: 'Brightness', min: -100, max: 100, step: 1 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100, step: 1 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100, step: 1 },
  { key: 'sharpness', label: 'Sharpness', min: 0, max: 100, step: 1 },
  { key: 'warmth', label: 'Warmth', min: -100, max: 100, step: 1 },
  { key: 'threshold', label: 'B&W threshold', min: -100, max: 100, step: 1 }
];

export const CROP_MIN = 0.04;
export const FILTER_PREVIEW_EDGE = 1400;
export const CARD_PREVIEW_EDGE = 1600;
