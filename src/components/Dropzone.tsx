import { useEffect, useRef, useState } from 'react';
import { addFiles } from '../lib/files';
import { UploadIcon } from './Icons';

export default function Dropzone() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDrag(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setDrag(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setDrag(false);
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        void addFiles(e.dataTransfer.files);
      }
    };
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragenter', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragenter', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  return (
    <section
      className={'dropzone' + (drag ? ' dragover' : '')}
      id="dropzone"
      tabIndex={0}
      role="button"
      aria-label="Add PDF or image files"
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
    >
      <input
        ref={inputRef}
        type="file"
        id="fileInput"
        multiple
        accept="application/pdf,image/png,image/jpeg,image/webp,image/gif,image/bmp,.pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp"
        hidden
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length) void addFiles(files);
          e.target.value = '';
        }}
      />
      <div className="dz-icon" aria-hidden="true"><UploadIcon /></div>
      <div className="dz-title">Drop PDFs or images here, or <span>browse files</span></div>
      <div className="dz-sub" id="dropSub">PDFs and images are processed entirely locally. Nothing leaves your device.</div>
    </section>
  );
}
