import { fmtBytes } from '../lib/util';
import { entryDims, statsKey } from '../lib/entry';
import { compKey, state } from '../lib/store';
import type { EditableEntry } from '../lib/types';

export function SlotBadge({ entry, isPage }: { entry: EditableEntry; isPage: boolean }) {
  const active = state.stage2 && (isPage ? state.stage1 : true) && (entry as EditableEntry & { compress?: boolean }).compress;
  if (!active) return null;
  const st = entry.stats;
  if (!st || st.key !== statsKey(entry, compKey())) return null;
  if (st.error) return <span className="badge badge-err" title={st.error}>preview failed</span>;
  const orig = (entry as EditableEntry & { size?: number }).size || 0;
  if (st.kept) {
    return <span className="badge badge-keep" title="Re-encoding was larger, so the original is kept">kept original ({fmtBytes(orig)})</span>;
  }
  const pct = orig > 0 ? Math.max(0, Math.round((1 - (st.finalSize || 0) / orig) * 100)) : 0;
  const base = entryDims(entry);
  const dims = st.width && st.height && (st.width !== base.width || st.height !== base.height) ? ` · ${st.width}×${st.height}` : '';
  return (
    <span className="badge badge-save" title={`${fmtBytes(orig)} → ${fmtBytes(st.finalSize || 0)}${dims}`}>
      ↓ {pct}% · {fmtBytes(st.finalSize || 0)}
    </span>
  );
}
