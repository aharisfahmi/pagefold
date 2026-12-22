import { downloadZip } from '../lib/pipeline';
import { usePagefold } from '../lib/store';
import { fmtBytes } from '../lib/util';

export default function OutputsPanel() {
  const s = usePagefold();
  if (!s.outputs.length) return null;
  const info = s.outputsInfo || { originalTotal: 0, finalTotal: 0 };
  const { originalTotal, finalTotal } = info;
  const pct = originalTotal > 0 ? Math.round((1 - finalTotal / originalTotal) * 100) : 0;
  let summary = `${s.outputs.length} file${s.outputs.length === 1 ? '' : 's'} · ${fmtBytes(finalTotal)}`;
  if (pct > 0) summary += ` · ${pct}% smaller than input (${fmtBytes(originalTotal)})`;
  else if (pct < 0) summary += ` · ${Math.abs(pct)}% larger than input (${fmtBytes(originalTotal)})`;
  else summary += ` · same size as input (${fmtBytes(originalTotal)})`;

  return (
    <section id="outputs" className="outputs">
      <div className="outputs-head">
        <h2>Output</h2>
        <div id="outputsSummary" className="outputs-summary">{summary}</div>
      </div>
      <div id="outputsList">
        {s.outputs.map((o) => (
          <div className="output-row" key={o.name}>
            <div className="output-info">
              <span className="output-icon">{o.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'IMG'}</span>
              <div>
                <div className="output-name">{o.name}</div>
                <div className="meta">{fmtBytes(o.size)}</div>
              </div>
            </div>
            <a className="btn btn-small" href={o.url} download={o.name}>Download</a>
          </div>
        ))}
      </div>
      <div id="outputsActions" className="outputs-actions">
        {s.outputs.length > 1 && (
          <button type="button" className="btn btn-secondary btn-small" id="zipBtn" onClick={() => { void downloadZip(); }}>
            Download all as ZIP
          </button>
        )}
      </div>
    </section>
  );
}
