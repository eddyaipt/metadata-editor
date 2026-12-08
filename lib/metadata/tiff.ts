// A TIFF / EXIF codec: read every IFD the file carries and write a fresh
// IFD0 + Exif IFD + GPS IFD area without touching a single pixel.
//
// Values are kept as the raw bytes of each entry, normalised to little-endian
// for the multi-byte numeric types, so a tag this editor does not know still
// round-trips unchanged.

export interface TiffEntry {
  tag: number;
  type: number;
  count: number;
  bytes: Uint8Array;
  /** Offset inside the buffer we are building; set by buildTiff. */
  at?: number;
}

export interface TiffTree {
  le: boolean;
  ifd0: TiffEntry[];
  exif: TiffEntry[];
  gps: TiffEntry[];
}

export const TAG_EXIF_IFD = 0x8769;
export const TAG_GPS_IFD = 0x8825;

const TYPE_SIZE: Record<number, number> = {
  1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8,
};

const utf8 = new TextDecoder("utf-8");

function swap(bytes: Uint8Array, type: number): Uint8Array {
  const unit = TYPE_SIZE[type] || 1;
  if (unit < 2) return bytes;
  const out = bytes.slice();
  for (let i = 0; i + unit <= out.length; i += unit) {
    for (let j = 0; j < unit >> 1; j++) {
      const a = out[i + j];
      out[i + j] = out[i + unit - 1 - j];
      out[i + unit - 1 - j] = a;
    }
  }
  return out;
}

export function parseTiff(b: Uint8Array): TiffTree | null {
  if (b.length < 8) return null;
  const le = b[0] === 0x49 && b[1] === 0x49;
  const be = b[0] === 0x4d && b[1] === 0x4d;
  if (!le && !be) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint16(2, le) !== 42) return null;
  const first = dv.getUint32(4, le);
  const seen = new Set<number>();

  const readIfd = (off: number): TiffEntry[] => {
    const out: TiffEntry[] = [];
    if (!off || off + 2 > b.length || seen.has(off)) return out;
    seen.add(off);
    const n = dv.getUint16(off, le);
    if (n > 512) return out;
    for (let i = 0; i < n; i++) {
      const at = off + 2 + i * 12;
      if (at + 12 > b.length) break;
      const tag = dv.getUint16(at, le);
      const type = dv.getUint16(at + 2, le);
      const count = dv.getUint32(at + 4, le);
      const size = (TYPE_SIZE[type] || 1) * count;
      let bytes: Uint8Array;
      if (size <= 4) {
        bytes = b.slice(at + 8, at + 8 + Math.max(size, 0));
      } else {
        const vp = dv.getUint32(at + 8, le);
        if (vp + size > b.length) continue;
        bytes = b.slice(vp, vp + size);
      }
      if (!le && (type === 3 || type === 4 || type === 9)) bytes = swap(bytes, type);
      if (!le && type === 5) {
        // RATIONAL = two LONGs; swap each 4-byte half, then each pair.
        const swapped = bytes.slice();
        for (let k = 0; k + 8 <= swapped.length; k += 8) {
          const a = swap(swapped.subarray(k, k + 4), 4);
          const c = swap(swapped.subarray(k + 4, k + 8), 4);
          swapped.set(a, k);
          swapped.set(c, k + 4);
        }
        bytes = swapped;
      }
      out.push({ tag, type, count, bytes });
    }
    return out;
  };

  const ifd0 = readIfd(first);
  const exifPtr = ifd0.find((e) => e.tag === TAG_EXIF_IFD);
  const gpsPtr = ifd0.find((e) => e.tag === TAG_GPS_IFD);
  const exif = exifPtr && exifPtr.bytes.length === 4 ? readIfd(new DataView(exifPtr.bytes.buffer, exifPtr.bytes.byteOffset, 4).getUint32(0, le)) : [];
  const gps = gpsPtr && gpsPtr.bytes.length === 4 ? readIfd(new DataView(gpsPtr.bytes.buffer, gpsPtr.bytes.byteOffset, 4).getUint32(0, le)) : [];
  return { le, ifd0, exif, gps };
}

export function blankTree(): TiffTree {
  return { le: true, ifd0: [], exif: [], gps: [] };
}

export function asciiValue(e?: TiffEntry): string {
  if (!e) return "";
  let end = e.bytes.length;
  for (let i = 0; i < e.bytes.length; i++) if (e.bytes[i] === 0) { end = i; break; }
  return utf8.decode(e.bytes.subarray(0, end)).trim();
}

export function numbers(e?: TiffEntry): number[] {
  if (!e) return [];
  const dv = new DataView(e.bytes.buffer, e.bytes.byteOffset, e.bytes.byteLength);
  const out: number[] = [];
  const unit = TYPE_SIZE[e.type] || 1;
  for (let i = 0; i + unit <= e.bytes.length; i += unit) {
    if (e.type === 3) out.push(dv.getUint16(i, true));
    else if (e.type === 9) out.push(dv.getInt32(i, true));
    else if (e.type === 4) out.push(dv.getUint32(i, true));
    else if (e.type === 1 || e.type === 6 || e.type === 7) out.push(e.bytes[i]);
    else out.push(0);
  }
  return out;
}

export function rationals(e?: TiffEntry): number[] {
  if (!e) return [];
  const dv = new DataView(e.bytes.buffer, e.bytes.byteOffset, e.bytes.byteLength);
  const out: number[] = [];
  const unit = e.type === 10 ? 8 : 8;
  for (let i = 0; i + unit <= e.bytes.length; i += unit) {
    const num = e.type === 10 ? dv.getInt32(i, true) : dv.getUint32(i, true);
    const den = e.type === 10 ? dv.getInt32(i + 4, true) : dv.getUint32(i + 4, true);
    out.push(den === 0 ? 0 : num / den);
  }
  return out;
}

function enc(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

export function asciiEntry(tag: number, value: string): TiffEntry {
  const raw = enc(value);
  const bytes = new Uint8Array(raw.length + 1);
  bytes.set(raw);
  return { tag, type: 2, count: bytes.length, bytes };
}

export function shortEntry(tag: number, value: number): TiffEntry {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return { tag, type: 3, count: 1, bytes };
}

export function longEntry(tag: number, value: number): TiffEntry {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return { tag, type: 4, count: 1, bytes };
}

export function rationalEntry(tag: number, pairs: [number, number][], signed = false): TiffEntry {
  const bytes = new Uint8Array(pairs.length * 8);
  const dv = new DataView(bytes.buffer);
  pairs.forEach(([n, d], i) => {
    if (signed) dv.setInt32(i * 8, n, true);
    else dv.setUint32(i * 8, n, true);
    if (signed) dv.setInt32(i * 8 + 4, d, true);
    else dv.setUint32(i * 8 + 4, d, true);
  });
  return { tag, type: signed ? 10 : 5, count: pairs.length, bytes };
}

export function byteEntry(tag: number, value: number): TiffEntry {
  return { tag, type: 1, count: 1, bytes: new Uint8Array([value & 0xff]) };
}

/** Replace the entry with this tag (or append it) and return the new list. */
export function putEntry(list: TiffEntry[], entry: TiffEntry): TiffEntry[] {
  const out = list.filter((e) => e.tag !== entry.tag);
  out.push(entry);
  return out;
}

export function dropEntry(list: TiffEntry[], tag: number): TiffEntry[] {
  return list.filter((e) => e.tag !== tag);
}

export function findEntry(list: TiffEntry[], tag: number): TiffEntry | undefined {
  return list.find((e) => e.tag === tag);
}

/**
 * Serialise the three IFDs into one TIFF block. `base` is the offset the block
 * will sit at in the file that owns it (0 for a standalone block or a JPEG
 * APP1 payload); every pointer written is base + its offset in this buffer.
 */
export function buildTiff(blocks: { ifd0: TiffEntry[]; exif: TiffEntry[]; gps: TiffEntry[] }, base = 0): Uint8Array {
  const ifd0 = blocks.ifd0.filter((e) => e.tag !== TAG_EXIF_IFD && e.tag !== TAG_GPS_IFD).slice();
  const exif = blocks.exif.slice();
  const gps = blocks.gps.slice();
  if (exif.length) ifd0.push({ tag: TAG_EXIF_IFD, type: 4, count: 1, bytes: new Uint8Array(4) });
  if (gps.length) ifd0.push({ tag: TAG_GPS_IFD, type: 4, count: 1, bytes: new Uint8Array(4) });
  const byTag = (a: TiffEntry, b: TiffEntry) => a.tag - b.tag;
  ifd0.sort(byTag);
  exif.sort(byTag);
  gps.sort(byTag);

  const ifdSize = (n: number) => 2 + 12 * n + 4;
  const ifd0At = 8;
  const exifAt = ifd0At + ifdSize(ifd0.length);
  const gpsAt = exifAt + ifdSize(exif.length);
  let cursor = gpsAt + ifdSize(gps.length);

  const place = (list: TiffEntry[]) => {
    for (const e of list) {
      if (e.bytes.length > 4) {
        e.at = cursor;
        cursor += e.bytes.length + (e.bytes.length % 2);
      } else {
        e.at = -1;
      }
    }
  };
  place(ifd0);
  place(exif);
  place(gps);

  const out = new Uint8Array(cursor);
  const dv = new DataView(out.buffer);
  out[0] = 0x49;
  out[1] = 0x49;
  dv.setUint16(2, 42, true);
  dv.setUint32(4, base + ifd0At, true);

  const writeIfd = (list: TiffEntry[], at: number, pointerFor?: (tag: number) => number) => {
    dv.setUint16(at, list.length, true);
    list.forEach((e, i) => {
      const p = at + 2 + i * 12;
      dv.setUint16(p, e.tag, true);
      dv.setUint16(p + 2, e.type || 7, true);
      dv.setUint32(p + 4, e.count || 0, true);
      const ptr = pointerFor && (e.tag === TAG_EXIF_IFD || e.tag === TAG_GPS_IFD) ? pointerFor(e.tag) : 0;
      if (ptr) {
        dv.setUint32(p + 8, ptr, true);
        return;
      }
      if (e.bytes.length > 4) {
        dv.setUint32(p + 8, base + (e.at || 0), true);
        out.set(e.bytes, e.at || 0);
      } else {
        out.set(e.bytes, p + 8);
      }
    });
    dv.setUint32(at + 2 + list.length * 12, 0, true);
  };

  writeIfd(ifd0, ifd0At, (tag) => (tag === TAG_EXIF_IFD ? base + exifAt : base + gpsAt));
  writeIfd(exif, exifAt);
  writeIfd(gps, gpsAt);
  return out;
}
