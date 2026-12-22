import { usePagefold } from '../lib/store';

export default function ProgressBar() {
  const s = usePagefold();
  if (!s.progress) return null;
  const pct = s.progress.pct;
  return (
    <div id="progress" className={'progress' + (pct == null ? ' indeterminate' : '')}>
      <div className="progress-text" id="progressText">{s.progress.text}</div>
      <div
        className="progress-track"
        id="progressTrack"
        role="progressbar"
        aria-label="Progress"
        aria-valuenow={pct != null ? Math.round(pct) : undefined}
      >
        <div
          className="progress-fill"
          id="progressFill"
          style={pct != null ? { width: Math.max(0, Math.min(100, pct)) + '%' } : undefined}
        />
      </div>
    </div>
  );
}
