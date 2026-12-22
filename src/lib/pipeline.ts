import { zipSync } from 'fflate';
import { editedFormat, entryDims, hasEdits, statsKey } from './entry';
import { compressImage } from './image';
import { buildPdf, type PdfPart } from './pdf';
import { ensureAllRendered } from './rendering';
import { scheduleLiveStats } from './stats';
import { bump, clearOutputs, compKey, hideProgress, parseMaxEdge, pdfRenderKey, showProgress, state, toast } from './store';
import { baseName, extFor, friendlyError, pdfBaseName, sanitizeName, triggerDownload, uniqueName } from './util';
import type { EditableEntry, OutputFile } from './types';

interface Job {
  kind: 'image' | 'pdf';
  label: string;
  name?: string;
  bytes?: Uint8Array;
  baseName?: string;
  blob?: Blob;
  size: number;
  type?: string;
  compress?: boolean;
  width?: number;
  height?: number;
  entry?: EditableEntry & { blob: Blob };
}

export async function runPipeline(): Promise<void> {
  if (state.busy) return;
  if (!state.items.length) { toast('Add a PDF or some images first.'); return; }

  state.busy = true;
  state.runPhase = null;
  bump();
  clearOutputs();
  let finished = false;
  try {
    if (state.stage1) {
      state.runPhase = 'render';
      showProgress('Rendering PDF pages…', null);
      await ensureAllRendered();
    }
    state.runPhase = 'process';
    const s1 = state.stage1;
    const s2 = state.stage2;
    const s3 = state.stage3;
    const rKey = pdfRenderKey();
    const jobs: Job[] = [];
    for (const item of state.items) {
      if (item.removed) continue;
      if (item.kind === 'pdf') {
        if (s1) {
          if (!item.pages.length || item.renderedWith !== rKey || (item.error && item.failedKey === rKey)) {
            throw new Error(`Could not render PDF “${item.name}”${item.error ? `: ${item.error}` : ''}`);
          }
          for (const p of item.pages) {
            jobs.push({
              kind: 'image',
              label: `${item.name} · page ${p.pageNum}`,
              baseName: `${baseName(item.name)} - p${p.pageNum}`,
              blob: p.blob,
              size: p.size,
              type: p.blob.type,
              compress: s2 && p.compress,
              width: p.width,
              height: p.height,
              entry: p
            });
          }
        } else {
          jobs.push({ kind: 'pdf', label: item.name, name: item.name, bytes: item.bytes, size: item.size });
        }
      } else {
        jobs.push({
          kind: 'image',
          label: item.name,
          baseName: baseName(item.name),
          blob: item.blob,
          size: item.size,
          type: item.blob.type || item.origType || 'image/jpeg',
          compress: s2 && item.compress,
          width: item.width,
          height: item.height,
          entry: item
        });
      }
    }
    if (!jobs.length) throw new Error('There are no files to process.');

    const pdfParts: PdfPart[] = [];
    const outputs: OutputFile[] = [];
    const usedNames = new Set<string>();
    let originalTotal = 0;
    const total = jobs.length;
    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i];
      showProgress(`Processing ${job.label} (${i + 1}/${total})…`, Math.round((i / total) * 90));
      originalTotal += job.size;
      if (job.kind === 'pdf') {
        pdfParts.push({ kind: 'pdf', name: job.name || job.label, bytes: job.bytes as Uint8Array });
        if (!s3) {
          const name = uniqueName(job.name || job.label, usedNames);
          outputs.push({ name, blob: new Blob([new Uint8Array(job.bytes as Uint8Array)], { type: 'application/pdf' }), size: job.size });
        }
        continue;
      }
      let blob = job.blob as Blob;
      let width = job.width || 0;
      let height = job.height || 0;
      let stats = null;
      const entry = job.entry as EditableEntry & { blob: Blob };
      const edits = hasEdits(entry);
      if (job.compress || edits) {
        const filter = entry.filter || 'none';
        const format = job.compress ? state.compFormat : editedFormat(entry, entry.blob.type);
        const out = await compressImage(job.blob as Blob, {
          format,
          quality: job.compress ? state.quality / 100 : 0.95,
          maxEdge: job.compress ? parseMaxEdge() : 0,
          rotation: entry.rotation,
          crop: entry.crop,
          filter,
          adjust: entry.adjust || null,
          baseEngine: entry.baseEngine || null
        });
        const kept = !!job.compress && !edits && out.blob.size >= (job.blob as Blob).size;
        if (job.compress) {
          const ed = entryDims(entry);
          stats = {
            key: statsKey(entry, compKey()),
            outSize: out.blob.size,
            kept,
            finalSize: kept ? (job.blob as Blob).size : out.blob.size,
            width: kept ? ed.width : out.width,
            height: kept ? ed.height : out.height
          };
        }
        if (!kept) { blob = out.blob; width = out.width; height = out.height; }
      }
      entry.stats = stats;
      bump();
      if (s3) {
        pdfParts.push({ kind: 'image', name: job.label, blob, width, height });
      } else {
        const ext = extFor(blob.type || job.type || 'image/jpeg');
        const name = uniqueName(`${sanitizeName(job.baseName || job.label)}.${ext}`, usedNames);
        outputs.push({ name, blob, size: blob.size });
      }
      await new Promise((r) => setTimeout(r, 0));
    }

    if (s3) {
      showProgress('Building PDF…', 94);
      const pdfName = pdfBaseName(state.pdfName);
      const bytes = await buildPdf(pdfParts, {
        pageSize: state.pageSize,
        orientation: state.orientation,
        fitMode: state.fitMode,
        marginMm: state.marginMm,
        autoLandscape: state.autoLandscape
      }, pdfName);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      outputs.push({ name: `${pdfName}.pdf`, blob, size: blob.size });
    }
    if (!outputs.length) throw new Error('Nothing to output.');
    for (const o of outputs) o.url = URL.createObjectURL(o.blob);
    state.outputs = outputs;
    const finalTotal = outputs.reduce((s, o) => s + o.size, 0);
    state.outputsInfo = { originalTotal, finalTotal };
    state.progress = { text: 'Done', pct: 100 };
    bump();
    finished = true;
  } catch (err) {
    console.error(err);
    toast(`Run failed: ${friendlyError(err)}`);
  } finally {
    state.busy = false;
    state.runPhase = null;
    bump();
    scheduleLiveStats();
    if (finished) window.setTimeout(() => { if (!state.busy) hideProgress(); }, 1000);
    else hideProgress();
  }
}

export async function downloadZip(): Promise<void> {
  if (!state.outputs.length) return;
  try {
    const files: Record<string, Uint8Array> = {};
    for (const o of state.outputs) {
      files[o.name] = new Uint8Array(await o.blob.arrayBuffer());
    }
    const zipped = zipSync(files, { level: 0 });
    const blob = new Blob([zipped as BlobPart], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'output.zip');
    window.setTimeout(() => { try { URL.revokeObjectURL(url); } catch { /* ignore */ } }, 30000);
  } catch (err) {
    toast('Could not build ZIP: ' + friendlyError(err));
  }
}
