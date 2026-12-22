import { runPipeline } from '../lib/pipeline';
import { usePagefold } from '../lib/store';

export default function ActionBar() {
  const s = usePagefold();
  const images = s.items.filter((it) => it.kind === 'image').length;
  const pdfs = s.items.filter((it) => it.kind === 'pdf').length;
  const totalImages = s.items.reduce(
    (n, it) => n + (it.kind === 'image' ? 1 : 0) + (it.kind === 'pdf' && s.stage1 && it.pages ? it.pages.length : 0),
    0
  );
  let summary = <>Add a PDF or some images to begin.</>;
  if (s.items.length) {
    const inParts: string[] = [];
    if (images) inParts.push(`${images} image${images === 1 ? '' : 's'}`);
    if (pdfs) inParts.push(`${pdfs} PDF${pdfs === 1 ? '' : 's'}`);
    const steps: string[] = [];
    if (s.stage1 && pdfs) steps.push('render PDF pages');
    if (s.stage2) steps.push('compress');
    steps.push(s.stage3 ? 'build PDF' : 'download files');
    const outCount = s.stage3 ? '1 PDF' : `${totalImages || pdfs} file${(totalImages || pdfs) === 1 ? '' : 's'}`;
    summary = (
      <>
        <strong>{inParts.join(' + ') || 'No files'}</strong> → {steps.join(' → ')} · output: {outCount}
      </>
    );
  }
  return (
    <div className="action-bar">
      <div id="summary" className="summary">{summary}</div>
      <button
        type="button"
        className="btn"
        id="runBtn"
        disabled={s.busy || !s.items.length || !s.libsReady}
        onClick={() => { void runPipeline(); }}
      >
        {s.busy ? 'Running…' : 'Run'}
      </button>
    </div>
  );
}
