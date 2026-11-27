/** Encodage compact des modifications de blocs : varints delta + base64. */

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function encodeEdits(m: ReadonlyMap<number, number>): string {
  const keys = [...m.keys()].sort((a, b) => a - b);
  const bytes: number[] = [];
  let prev = 0;
  for (const k of keys) {
    let d = k - prev;
    prev = k;
    while (d >= 0x80) { bytes.push((d & 0x7f) | 0x80); d >>>= 7; }
    bytes.push(d);
    bytes.push(m.get(k)!);
  }
  return toB64(new Uint8Array(bytes));
}

export function decodeEdits(s: string): Map<number, number> {
  const b = fromB64(s);
  const m = new Map<number, number>();
  let i = 0, prev = 0;
  while (i < b.length) {
    let d = 0, shift = 0, byte: number;
    do {
      if (i >= b.length) throw new Error('Modifications tronquées');
      byte = b[i++];
      d |= (byte & 0x7f) << shift;
      shift += 7;
    } while (byte & 0x80);
    if (i >= b.length) throw new Error('Modifications tronquées');
    prev += d;
    m.set(prev, b[i++]);
  }
  return m;
}

/** Somme de contrôle FNV-1a 32 bits. */
export function checksum(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
