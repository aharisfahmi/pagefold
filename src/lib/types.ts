export type FilterValue =
  | 'none' | 'auto' | 'doc-white' | 'bw' | 'gray' | 'high' | 'ink'
  | 'warm' | 'faded' | 'cool' | 'blueprint' | 'pencil' | 'custom';

export type Engine = 'none' | 'gray' | 'scan' | 'bw' | 'color' | 'sepia' | 'blueprint' | 'pencil';

export type AdjustKey = 'brightness' | 'contrast' | 'saturation' | 'sharpness' | 'warmth' | 'threshold';

export type Adjust = Record<AdjustKey, number>;

export interface CropRect { x: number; y: number; w: number; h: number }

export interface Stats {
  key: string;
  outSize?: number;
  kept?: boolean;
  finalSize?: number;
  width?: number;
  height?: number;
  error?: string;
}

export interface EditableEntry {
  id: string;
  name?: string;
  width: number;
  height: number;
  rotation: number;
  crop: CropRect | null;
  filter: FilterValue;
  baseEngine: Engine;
  adjust: Adjust;
  previewUrl: string | null;
  previewToken: number;
  stats: Stats | null;
}

export interface ImageItem extends EditableEntry {
  kind: 'image';
  name: string;
  blob: Blob;
  size: number;
  type: string;
  origType: string;
  width: number;
  height: number;
  url: string;
  compress: boolean;
  removed: boolean;
}

export interface PdfPage extends EditableEntry {
  pageNum: number;
  blob: Blob;
  size: number;
  width: number;
  height: number;
  url: string;
  compress: boolean;
}

export interface PdfItem {
  kind: 'pdf';
  id: string;
  name: string;
  bytes: Uint8Array;
  size: number;
  pageCount: number;
  pages: PdfPage[];
  renderedWith: string | null;
  renderPromise: Promise<void> | null;
  error: string | null;
  failedKey: string | null;
  rendering: boolean;
  removed: boolean;
}

export type Item = ImageItem | PdfItem;

export interface OutputFile {
  name: string;
  blob: Blob;
  size: number;
  url?: string;
}

export interface ToastMessage { id: number; kind: 'err' | 'ok'; text: string }

export interface ProgressState { text: string; pct: number | null }

export interface CropSession {
  entryId: string;
  isPage: boolean;
  label: string;
  rotation: number;
  rect: CropRect;
  aspect: 'free' | 'orig' | '1' | 'a4';
  dispW: number;
  dispH: number;
}

export interface AdjustSession {
  entryId: string;
  isPage: boolean;
  label: string;
  filter: FilterValue;
  baseEngine: Engine;
  adjust: Adjust;
  showOriginal: boolean;
}

export interface PagefoldState {
  items: Item[];
  stage1: boolean;
  renderDpi: number;
  renderFormat: 'image/jpeg' | 'image/png';
  stage2: boolean;
  compFormat: 'image/jpeg' | 'image/webp';
  quality: number;
  maxEdge: string;
  stage3: boolean;
  pageSize: 'fit' | 'a4' | 'letter';
  orientation: 'auto' | 'portrait' | 'landscape';
  fitMode: 'contain' | 'cover';
  marginMm: number;
  autoLandscape: boolean;
  pdfName: string;
  busy: boolean;
  runPhase: 'render' | 'process' | null;
  renderingCount: number;
  outputs: OutputFile[];
  outputsInfo: { originalTotal: number; finalTotal: number } | null;
  progress: ProgressState | null;
  toasts: ToastMessage[];
  banner: string | null;
  libsReady: boolean;
  crop: CropSession | null;
  adjust: AdjustSession | null;
  dragover: boolean;
}
