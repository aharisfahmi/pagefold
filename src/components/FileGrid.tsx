import { formatLabel, fmtBytes } from '../lib/util';
import { entryDims } from '../lib/entry';
import { clearAll, moveItem, movePage, removeItem, setAllCompress, setCompress } from '../lib/files';
import { beginReorder } from '../lib/reorder';
import { pdfRenderKey, state, usePagefold } from '../lib/store';
import { SlotBadge } from './Badges';
import DragHandle from './DragHandle';
import { EditBadge, EditButtons, FilterSelect } from './EntryBits';
import type { ImageItem, PdfItem, PdfPage } from '../lib/types';

function ImageCard({ item, first, last }: { item: ImageItem; first: boolean; last: boolean }) {
  const dims = entryDims(item);
  return (
    <article className="card" data-id={item.id}>
      <div className="card-top">
        <div className="thumb"><img src={item.previewUrl || item.url} alt="" loading="lazy" draggable={false} /></div>
        <div className="card-info">
          <div className="card-name" title={item.name}>{item.name}</div>
          <div className="meta">{dims.width} × {dims.height} px · {fmtBytes(item.size)}</div>
          <div className="badges">
            <EditBadge entry={item} />
            <span className="badge-slot" data-slot={item.id}><SlotBadge entry={item} isPage={false} /></span>
          </div>
          <FilterSelect entry={item} />
        </div>
      </div>
      <div className="card-foot">
        {state.stage2
          ? (
            <label className="check">
              <input
                type="checkbox"
                data-comp={item.id}
                checked={item.compress}
                onChange={(e) => setCompress(item.id, e.target.checked)}
              />{' '}Compress
            </label>
          )
          : <span className="muted small">Compression off</span>}
        <div className="card-actions">
          <DragHandle kind="item" id={item.id} />
          <EditButtons entry={item} />
          <button type="button" className="icon-btn" data-action="up" data-id={item.id} title="Move earlier" aria-label="Move earlier" disabled={first} onClick={() => moveItem(item.id, -1)}>↑</button>
          <button type="button" className="icon-btn" data-action="down" data-id={item.id} title="Move later" aria-label="Move later" disabled={last} onClick={() => moveItem(item.id, 1)}>↓</button>
          <button type="button" className="icon-btn danger" data-action="remove" data-id={item.id} title="Remove" aria-label="Remove file" onClick={() => removeItem(item.id)}>✕</button>
        </div>
      </div>
    </article>
  );
}

function PageCard({ page, pi, total, parentId }: { page: PdfPage; pi: number; total: number; parentId: string }) {
  return (
    <div className="page-card" data-id={page.id}>
      <img src={page.previewUrl || page.url} alt={`Page ${page.pageNum}`} loading="lazy" draggable={false} />
      <div className="page-meta"><span>Page {page.pageNum}</span><span>{fmtBytes(page.size)}</span></div>
      <FilterSelect entry={page} />
      <div className="page-actions">
        <DragHandle kind="page" id={page.id} parent={parentId} tiny />
        <EditButtons entry={page} tiny />
        <button type="button" className="icon-btn tiny" data-action="pageup" data-id={parentId} data-page={page.id} title="Move page earlier" aria-label="Move page earlier" disabled={pi === 0} onClick={() => movePage(parentId, page.id, -1)}>↑</button>
        <button type="button" className="icon-btn tiny" data-action="pagedown" data-id={parentId} data-page={page.id} title="Move page later" aria-label="Move page later" disabled={pi === total - 1} onClick={() => movePage(parentId, page.id, 1)}>↓</button>
      </div>
      <div className="page-badges">
        <EditBadge entry={page} />
        <span className="badge-slot" data-slot={page.id}><SlotBadge entry={page} isPage /></span>
      </div>
      {state.stage2 && (
        <label className="check">
          <input
            type="checkbox"
            data-comp={page.id}
            checked={page.compress}
            onChange={(e) => setCompress(page.id, e.target.checked)}
          />{' '}Compress
        </label>
      )}
    </div>
  );
}

function PdfCard({ item, first, last }: { item: PdfItem; first: boolean; last: boolean }) {
  const rKey = pdfRenderKey();
  const curErr = !!(item.error && item.failedKey === rKey);
  const isRendering = !!(item.rendering || item.renderPromise);
  let statusBadge;
  if (!state.stage1) {
    statusBadge = <span className="badge badge-pass">Pass-through · original pages kept</span>;
  } else if (curErr) {
    statusBadge = <span className="badge badge-err" title={item.error || ''}>{item.error}</span>;
  } else if (isRendering) {
    statusBadge = <span className="badge badge-info">Rendering pages…</span>;
  } else if (item.renderedWith === rKey) {
    statusBadge = (
      <span className="badge badge-info">
        {item.pages.length} page{item.pages.length === 1 ? '' : 's'} · {state.renderDpi} DPI · {formatLabel(state.renderFormat)}
      </span>
    );
  } else {
    statusBadge = <span className="badge badge-info">Waiting to render…</span>;
  }

  const showPages = state.stage1 && item.pages.length > 0 && !curErr;
  let pagesHtml = null;
  if (showPages) {
    pagesHtml = (
      <div className="pages">
        {item.pages.map((p, pi) => (
          <PageCard key={p.id} page={p} pi={pi} total={item.pages.length} parentId={item.id} />
        ))}
      </div>
    );
  } else if (state.stage1) {
    let text: string;
    if (curErr) text = 'Pages could not be rendered.';
    else if (isRendering) text = `Rendering ${item.pageCount} page${item.pageCount === 1 ? '' : 's'} at ${state.renderDpi} DPI · ${formatLabel(state.renderFormat)}…`;
    else text = 'Pages will be rendered shortly…';
    pagesHtml = <div className="pages-placeholder">{text}</div>;
  }

  const footNote = state.stage1
    ? (state.stage2 ? 'Tick individual pages to compress' : '')
    : 'Enable step 1 to render pages as images';

  return (
    <article className={'card card-pdf wide' + (state.stage1 ? ' expanded' : '')} data-id={item.id}>
      <div className="card-top">
        <div className="thumb pdf-thumb"><span className="pdf-tag">PDF</span><span className="pdf-count">{item.pageCount} pg</span></div>
        <div className="card-info">
          <div className="card-name" title={item.name}>{item.name}</div>
          <div className="meta">{item.pageCount} page{item.pageCount === 1 ? '' : 's'} · {fmtBytes(item.size)}</div>
          <div className="badges">{statusBadge}</div>
        </div>
      </div>
      {pagesHtml}
      <div className="card-foot">
        <span className="muted small">{footNote}</span>
        <div className="card-actions">
          <DragHandle kind="item" id={item.id} />
          <button type="button" className="icon-btn" data-action="up" data-id={item.id} title="Move earlier" aria-label="Move earlier" disabled={first} onClick={() => moveItem(item.id, -1)}>↑</button>
          <button type="button" className="icon-btn" data-action="down" data-id={item.id} title="Move later" aria-label="Move later" disabled={last} onClick={() => moveItem(item.id, 1)}>↓</button>
          <button type="button" className="icon-btn danger" data-action="remove" data-id={item.id} title="Remove" aria-label="Remove file" onClick={() => removeItem(item.id)}>✕</button>
        </div>
      </div>
    </article>
  );
}

export default function FileGrid() {
  const s = usePagefold();
  if (!s.items.length) return null;
  const count = s.items.reduce((n, it) => n + (it.kind === 'image' ? 1 : (s.stage1 && it.pages.length ? it.pages.length : 0)), 0);
  return (
    <section id="gridWrap">
      <div className="section-head">
        <h2>Files <span className="muted small" id="countLabel">· {count} image{count === 1 ? '' : 's'} in pipeline</span></h2>
        <div className="bulk" id="bulkControls">
          <button type="button" className="btn-ghost" id="selectAllCompBtn" hidden={!s.stage2} onClick={() => setAllCompress(true)}>Compress all</button>
          <button type="button" className="btn-ghost" id="selectNoneCompBtn" hidden={!s.stage2} onClick={() => setAllCompress(false)}>Skip all</button>
          <button type="button" className="btn-ghost danger" id="clearAllBtn" onClick={clearAll}>Clear all</button>
        </div>
      </div>
      <div id="grid" className="grid" onPointerDown={(e) => beginReorder(e.nativeEvent)}>
        {s.items.map((item, idx) => {
          const first = idx === 0;
          const last = idx === s.items.length - 1;
          return item.kind === 'image'
            ? <ImageCard key={item.id} item={item} first={first} last={last} />
            : <PdfCard key={item.id} item={item} first={first} last={last} />;
        })}
      </div>
    </section>
  );
}
