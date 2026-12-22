import { FILTERS } from '../lib/constants';
import { entryDims, hasEdits } from '../lib/entry';
import { filterBadgeLabel, filterLabel } from '../lib/constants';
import { rotateEntry, resetEntry } from '../lib/edits';
import { selectFilter } from '../lib/files';
import { openAdjustEditor } from '../lib/adjustSession';
import { openCropEditor } from '../lib/cropSession';
import { normRot } from '../lib/util';
import { AdjustIcon, CropIcon } from './Icons';
import type { EditableEntry, FilterValue } from '../lib/types';

export function EditBadge({ entry }: { entry: EditableEntry }) {
  if (!hasEdits(entry)) return null;
  const d = entryDims(entry);
  const rot = normRot(entry.rotation);
  const filter = entry.filter || 'none';
  const parts: string[] = ['Edited'];
  if (rot) parts.push(`${rot}°`);
  if (filter !== 'none') parts.push(filterBadgeLabel(filter) || filterLabel(filter));
  parts.push(`${d.width}×${d.height}`);
  return (
    <span
      className="badge badge-edit"
      title={`Rotation ${rot}° · ${filter === 'none' ? 'No filter' : filterLabel(filter)} · ${d.width} × ${d.height} px`}
    >
      {parts.join(' · ')}
    </span>
  );
}

export function FilterSelect({ entry }: { entry: EditableEntry }) {
  return (
    <label className="filter-row" title="Document filter">
      <span>Filter</span>
      <select
        className="filter-select"
        data-filter={entry.id}
        aria-label="Document filter"
        value={entry.filter || 'none'}
        onChange={(e) => selectFilter(entry.id, e.target.value as FilterValue)}
      >
        {FILTERS.map((f) => (
          <option key={f.value} value={f.value}>{f.label}</option>
        ))}
      </select>
    </label>
  );
}

export function EditButtons({ entry, tiny = false }: { entry: EditableEntry; tiny?: boolean }) {
  const cls = 'icon-btn' + (tiny ? ' tiny' : '');
  return (
    <>
      <button type="button" className={cls} data-action="rotl" data-id={entry.id} title="Rotate left" aria-label="Rotate left" onClick={() => rotateEntry(entry.id, -1)}>↺</button>
      <button type="button" className={cls} data-action="rotr" data-id={entry.id} title="Rotate right" aria-label="Rotate right" onClick={() => rotateEntry(entry.id, 1)}>↻</button>
      <button type="button" className={cls} data-action="crop" data-id={entry.id} title="Crop" aria-label="Crop" onClick={() => { void openCropEditor(entry.id); }}><CropIcon /></button>
      <button type="button" className={cls} data-action="adjust" data-id={entry.id} title="Filter & adjustments" aria-label="Filter and adjustments" onClick={() => { void openAdjustEditor(entry.id); }}><AdjustIcon /></button>
      {hasEdits(entry) && (
        <button type="button" className={cls} data-action="reset" data-id={entry.id} title="Reset edits" aria-label="Reset edits" onClick={() => resetEntry(entry.id)}>⟲</button>
      )}
    </>
  );
}
