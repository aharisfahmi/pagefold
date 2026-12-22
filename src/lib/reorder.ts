import { moveItemTo, movePageTo } from './files';

let active: {
  kind: string;
  id: string;
  parentId: string | null;
  card: HTMLElement;
  ghost: HTMLElement | null;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  target: HTMLElement | null;
  after: boolean;
} | null = null;

function scopeFor(kind: string, card: HTMLElement): ParentNode | null {
  if (kind === 'page') return card.closest('.pages');
  return document.getElementById('grid');
}

function clearIndicators(): void {
  document.querySelectorAll('.drop-before, .drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
}

function onMove(ev: PointerEvent): void {
  if (!active) return;
  const dx = ev.clientX - active.startX;
  const dy = ev.clientY - active.startY;
  if (!active.ghost) {
    if (Math.abs(dx) + Math.abs(dy) < 5) return;
    const rect = active.card.getBoundingClientRect();
    const ghost = active.card.cloneNode(true) as HTMLElement;
    ghost.classList.add('drag-ghost');
    ghost.classList.remove('dragging', 'drop-before', 'drop-after');
    ghost.style.width = rect.width + 'px';
    ghost.style.height = rect.height + 'px';
    ghost.style.left = rect.left + 'px';
    ghost.style.top = rect.top + 'px';
    document.body.appendChild(ghost);
    active.ghost = ghost;
    active.offsetX = active.startX - rect.left;
    active.offsetY = active.startY - rect.top;
    active.card.classList.add('dragging');
    document.body.classList.add('dragging-item');
  }
  ev.preventDefault();
  active.ghost.style.left = Math.round(ev.clientX - active.offsetX) + 'px';
  active.ghost.style.top = Math.round(ev.clientY - active.offsetY) + 'px';

  clearIndicators();
  const selector = active.kind === 'page' ? '.page-card' : '.card';
  const scope = scopeFor(active.kind, active.card);
  const els = scope ? Array.from(scope.querySelectorAll<HTMLElement>(selector)) : [];
  let best: HTMLElement | null = null;
  let bestDist = Infinity;
  let after = false;
  for (const el of els) {
    if (el === active.card) continue;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dist = Math.hypot(ev.clientX - cx, ev.clientY - cy);
    if (dist < bestDist) {
      bestDist = dist;
      best = el;
      after = ev.clientX > cx;
    }
  }
  if (best && bestDist < 320) {
    best.classList.add(after ? 'drop-after' : 'drop-before');
    active.target = best;
    active.after = after;
  } else {
    active.target = null;
  }
}

function finish(): void {
  if (!active) return;
  const drag = active;
  active = null;
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', finish);
  window.removeEventListener('pointercancel', finish);
  drag.ghost?.remove();
  drag.card.classList.remove('dragging');
  clearIndicators();
  document.body.classList.remove('dragging-item');
  if (!drag.ghost || !drag.target) return;
  const targetId = drag.target.dataset.id;
  if (!targetId || targetId === drag.id) return;
  if (drag.kind === 'page') {
    if (!drag.parentId) return;
    movePageTo(drag.parentId, drag.id, targetId, drag.after);
  } else {
    moveItemTo(drag.id, targetId, drag.after);
  }
}

export function beginReorder(ev: PointerEvent): void {
  if (ev.button !== 0 && ev.pointerType !== 'touch') return;
  const target = ev.target as HTMLElement | null;
  const handle = target?.closest<HTMLElement>('[data-drag]');
  if (!handle) return;
  const card = handle.closest<HTMLElement>('.card, .page-card');
  if (!card) return;
  ev.preventDefault();
  active = {
    kind: handle.dataset.drag || 'item',
    id: handle.dataset.id || '',
    parentId: handle.dataset.parent || null,
    card,
    ghost: null,
    startX: ev.clientX,
    startY: ev.clientY,
    offsetX: 0,
    offsetY: 0,
    target: null,
    after: false
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
}
