import { DragHandleIcon } from './Icons';

interface Props {
  kind: 'item' | 'page';
  id: string;
  parent?: string | null;
  tiny?: boolean;
}

export default function DragHandle({ kind, id, parent = null, tiny = false }: Props) {
  return (
    <button
      type="button"
      className={'icon-btn drag-handle' + (tiny ? ' tiny' : '')}
      data-drag={kind}
      data-id={id}
      {...(parent ? { 'data-parent': parent } : {})}
      title="Drag to reorder"
      aria-label="Drag to reorder"
    >
      <DragHandleIcon />
    </button>
  );
}
