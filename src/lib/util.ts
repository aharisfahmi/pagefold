let idCounter = 0;

export function uid(prefix: string): string {
  idCounter += 1;
  return prefix + idCounter;
}

export function fmtBytes(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n < 1024) return Math.round(n) + ' B';
  const units = ['KB', 'MB', 'GB'];
  let v = n;
  let i = -1;
  do {
    v /= 1024;
    i += 1;
  } while (v >= 1024 && i < units.length - 1);
  const value = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
  return value + ' ' + units[i];
}

export function baseName(name: string): string {
  return String(name || 'file').replace(/\.[^./\\]+$/, '');
}

export function sanitizeName(name: string): string {
  const input = String(name || 'file');
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const code = input.charCodeAt(i);
    if (code < 32 || '\\/:*?"<>|'.includes(ch)) out += '_';
    else out += ch;
  }
  return out.trim() || 'file';
}

export function pdfBaseName(name: string): string {
  const stripped = String(name || '').trim().replace(/\.pdf$/i, '').trim();
  if (!stripped) return 'result';
  const clean = sanitizeName(stripped).replace(/[. ]+$/g, '').trim();
  return clean || 'result';
}

export function uniqueName(name: string, used: Set<string>): string {
  const clean = sanitizeName(name);
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  const dot = clean.lastIndexOf('.');
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let k = 2;
  let candidate = `${stem} (${k})${ext}`;
  while (used.has(candidate)) {
    k += 1;
    candidate = `${stem} (${k})${ext}`;
  }
  used.add(candidate);
  return candidate;
}

export function extFor(type: string): string {
  switch (type) {
    case 'image/jpeg': return 'jpg';
    case 'image/png': return 'png';
    case 'image/webp': return 'webp';
    case 'image/gif': return 'gif';
    case 'image/bmp': return 'bmp';
    default: return 'img';
  }
}

export function mimeFromName(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name || '');
  switch ((m ? m[1] : '').toLowerCase()) {
    case 'png': return 'image/png';
    case 'jpg':
    case 'jpeg': return 'image/jpeg';
    case 'webp': return 'image/webp';
    case 'gif': return 'image/gif';
    case 'bmp': return 'image/bmp';
    default: return '';
  }
}

export function formatLabel(type: string): string {
  return type === 'image/png' ? 'PNG' : type === 'image/webp' ? 'WebP' : 'JPEG';
}

export function friendlyError(err: unknown): string {
  if (!err) return 'Unknown error';
  const e = err as { name?: string; message?: string };
  const name = e.name || '';
  const msg = e.message || String(err);
  if (name === 'PasswordException' || /password/i.test(msg)) return 'password-protected PDFs are not supported';
  if (name === 'InvalidPDFException') return 'invalid or corrupted PDF';
  if (/no pdf header|failed to parse/i.test(msg)) return 'invalid or corrupted PDF';
  if (name === 'EncryptedPDFError' || /encrypted/i.test(name + ' ' + msg)) return 'encrypted PDFs are not supported';
  if (name === 'EncodingError' || /cannot decode/i.test(msg)) return 'the image could not be decoded';
  return msg || name || 'Unknown error';
}

export function normRot(value: number): number {
  const n = Number(value) || 0;
  return ((Math.round(n / 90) * 90) % 360 + 360) % 360;
}

export function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

export function triggerDownload(url: string, name: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
