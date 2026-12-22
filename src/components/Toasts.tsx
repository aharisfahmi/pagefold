import { usePagefold } from '../lib/store';

export default function Toasts() {
  const s = usePagefold();
  return (
    <div className="toasts" id="toasts" aria-live="polite">
      {s.toasts.map((t) => (
        <div key={t.id} className={'toast ' + (t.kind === 'ok' ? 'ok' : 'err')}>{t.text}</div>
      ))}
    </div>
  );
}
