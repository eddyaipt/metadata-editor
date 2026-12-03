// The editor's engine: read the metadata a photo carries, change or remove the
// fields the visitor picks, and write the whole file back in its own container
// without re-encoding a pixel — then read our own output again to prove the
// values landed.
//
// Containers: JPEG (APP1 Exif, APP1 XMP, APP13 IPTC), PNG (eXIf, iTXt XMP),
// WebP (EXIF, XMP chunks), TIFF (IFD0 + Exif IFD + GPS IFD, XMP tag 0x02BC,
// IPTC tag 0x83BB). HEIC, AVIF and camera RAW are read only.

import {
  DATE_FIELDS,
  FIELD_BY_KEY,
  FIELDS,
  READ_ONLY_FORMATS,
  SENSITIVE_FIELDS,
  SWEEP_FIELDS,
  WRITABLE_FORMATS,
  type FieldDef,
} from "./fields";
import {
  TAG_EXIF_IFD,
  TAG_GPS_IFD,
  asciiEntry,
  asciiValue,
  blankTree,
  buildTiff,
  byteEntry,
  dropEntry,
  findEntry,
  longEntry,
  numbers,
  parseTiff,
  putEntry,
  rationalEntry,
  rationals,
  type TiffEntry,
  type TiffTree,
} from "./tiff";
import { buildIptc, readApp13, readIptc, writeApp13 } from "./iptc";
import { emptyPacket, readXmp, setXmpProperty } from "./xmp";

export type Format =
  | "jpeg"
  | "png"
  | "webp"
  | "tiff"
  | "heic"
  | "avif"
  | "raw"
  | "pdf"
  | "mp4"
  | "mp3"
  | "unknown";

export const FORMAT_LABEL: Record<Format, string> = {
  jpeg: "JPEG",
  png: "PNG",
  webp: "WebP",
  tiff: "TIFF",
  heic: "HEIC",
  avif: "AVIF",
  raw: "RAW",
  pdf: "PDF",
  mp4: "MP4",
  mp3: "MP3",
  unknown: "Unknown",
};

export const FORMAT_MIME: Record<Format, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  tiff: "image/tiff",
  heic: "image/heic",
  avif: "image/avif",
  raw: "image/x-raw",
  pdf: "application/pdf",
  mp4: "video/mp4",
  mp3: "audio/mpeg",
  unknown: "application/octet-stream",
};

const EXTENSION: Record<Format, string> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  tiff: "tif",
  heic: "heic",
  avif: "avif",
  raw: "raw",
  pdf: "pdf",
  mp4: "mp4",
  mp3: "mp3",
  unknown: "bin",
};

const XMP_HEAD = new Uint8Array([
  0x68, 0x74, 0x74, 0x70, 0x3a, 0x2f, 0x2f, 0x6e, 0x73, 0x2e, 0x61, 0x64, 0x6f, 0x62, 0x65, 0x2e,
  0x63, 0x6f, 0x6d, 0x2f, 0x78, 0x61, 0x70, 0x2f, 0x31, 0x2e, 0x30, 0x2f, 0x00,
]);

const utf8 = new TextEncoder();
const decoder = new TextDecoder("utf-8");

function concat(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function be16(b: Uint8Array, at: number): number {
  return (b[at] << 8) | b[at + 1];
}

function le16(b: Uint8Array, at: number): number {
  return b[at] | (b[at + 1] << 8);
}

function le32(b: Uint8Array, at: number): number {
  return (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
}

/** Does this buffer carry a format we can write back? */
export function isWritable(format: Format): boolean {
  return WRITABLE_FORMATS.indexOf(FORMAT_LABEL[format]) !== -1;
}

export function detectFormat(b: Uint8Array): Format {
  if (b.length < 12) return "unknown";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  const head = String.fromCharCode(b[0], b[1], b[2], b[3]);
  if (head === "RIFF" && String.fromCharCode(b[8], b[9], b[10], b[11]) === "WEBP") return "webp";
  if (head === "%PDF") return "pdf";
  if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 42 && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 42)) {
    if (b[8] === 0x43 && b[9] === 0x52) return "raw";
    return "tiff";
  }
  if (String.fromCharCode(b[4], b[5], b[6], b[7]) === "ftyp") {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    if (brand === "avif" || brand === "avis") return "avif";
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].indexOf(brand) !== -1) return "heic";
    return "mp4";
  }
  if (head.slice(0, 3) === "ID3") return "mp3";
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return "mp3";
  return "unknown";
}

export interface PhotoFacts {
  format: Format;
  label: string;
  mime: string;
  bytes: number;
  width: number;
  height: number;
  extension: string;
  writable: boolean;
}

function jpegSize(b: Uint8Array): [number, number] {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = b[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) break;
    const len = be16(b, i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return [be16(b, i + 7), be16(b, i + 5)];
    }
    i += 2 + len;
  }
  return [0, 0];
}

function pngSize(b: Uint8Array): [number, number] {
  if (b.length < 24) return [0, 0];
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return [view.getUint32(16), view.getUint32(20)];
}

function webpChunks(b: Uint8Array): { fourcc: string; start: number; end: number; data: Uint8Array }[] {
  const out: { fourcc: string; start: number; end: number; data: Uint8Array }[] = [];
  let at = 12;
  while (at + 8 <= b.length) {
    const fourcc = String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
    const size = le32(b, at + 4);
    const start = at + 8;
    const end = Math.min(start + size, b.length);
    out.push({ fourcc, start, end, data: b.subarray(start, end) });
    at = start + size + (size % 2);
  }
  return out;
}

function webpSize(b: Uint8Array): [number, number] {
  for (const c of webpChunks(b)) {
    if (c.fourcc === "VP8X" && c.data.length >= 10) {
      return [1 + (c.data[4] | (c.data[5] << 8) | (c.data[6] << 16)), 1 + (c.data[7] | (c.data[8] << 8) | (c.data[9] << 16))];
    }
    if (c.fourcc === "VP8 " && c.data.length >= 10 && c.data[3] === 0x9d && c.data[4] === 0x01 && c.data[5] === 0x2a) {
      return [le16(c.data, 6) & 0x3fff, le16(c.data, 8) & 0x3fff];
    }
    if (c.fourcc === "VP8L" && c.data.length >= 5 && c.data[0] === 0x2f) {
      const bits = c.data[1] | (c.data[2] << 8) | (c.data[3] << 16) | (c.data[4] << 24);
      return [1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)];
    }
  }
  return [0, 0];
}

function tiffSize(tree: TiffTree | null): [number, number] {
  if (!tree) return [0, 0];
  const w = findEntry(tree.ifd0, 0x0100);
  const h = findEntry(tree.ifd0, 0x0101);
  const wn = numbers(w);
  const hn = numbers(h);
  return [wn.length ? wn[0] : 0, hn.length ? hn[0] : 0];
}

export function factsOf(b: Uint8Array, format: Format): PhotoFacts {
  let size: [number, number] = [0, 0];
  if (format === "jpeg") size = jpegSize(b);
  else if (format === "png") size = pngSize(b);
  else if (format === "webp") size = webpSize(b);
  else if (format === "tiff" || format === "raw") size = tiffSize(parseTiff(b));
  return {
    format,
    label: FORMAT_LABEL[format],
    mime: FORMAT_MIME[format],
    bytes: b.length,
    width: size[0],
    height: size[1],
    extension: EXTENSION[format],
    writable: isWritable(format),
  };
}

/* ------------------------------------------------------------------ blocks */

export interface Meta {
  tree: TiffTree | null;
  iptc: Record<string, string>;
  xmp: string | null;
}

function readJpeg(b: Uint8Array): { segments: { marker: number; start: number; end: number; payload: Uint8Array }[]; tail: number } {
  const segments: { marker: number; start: number; end: number; payload: Uint8Array }[] = [];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) break;
    const marker = b[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (marker === 0xda) return { segments, tail: i };
    const len = be16(b, i + 2);
    if (len < 2) break;
    const start = i;
    const end = i + 2 + len;
    segments.push({ marker, start, end: Math.min(end, b.length), payload: b.subarray(i + 4, Math.min(end, b.length)) });
    i = end;
  }
  return { segments, tail: b.length };
}

function startsWith(p: Uint8Array, bytes: number[]): boolean {
  if (p.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i++) if (p[i] !== bytes[i]) return false;
  return true;
}

function pngChunks(b: Uint8Array): { type: string; start: number; end: number; data: Uint8Array }[] {
  const out: { type: string; start: number; end: number; data: Uint8Array }[] = [];
  let at = 8;
  while (at + 12 <= b.length) {
    const len = ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
    const type = String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]);
    const start = at + 8;
    const end = Math.min(start + len, b.length);
    out.push({ type, start, end, data: b.subarray(start, end) });
    if (type === "IEND") break;
    at = end + 4;
  }
  return out;
}

function readMeta(b: Uint8Array, format: Format): Meta {
  const meta: Meta = { tree: null, iptc: {}, xmp: null };
  if (format === "jpeg") {
    const { segments } = readJpeg(b);
    for (const s of segments) {
      if (s.marker === 0xe1 && startsWith(s.payload, [0x45, 0x78, 0x69, 0x66, 0, 0])) {
        meta.tree = parseTiff(s.payload.subarray(6));
      } else if (s.marker === 0xe1 && startsWith(s.payload, Array.from(XMP_HEAD))) {
        meta.xmp = decoder.decode(s.payload.subarray(XMP_HEAD.length));
      } else if (s.marker === 0xed && startsWith(s.payload, [0x50, 0x68, 0x6f, 0x74, 0x6f, 0x73, 0x68, 0x6f, 0x70, 0x20, 0x33, 0x2e, 0x30, 0x00])) {
        const iim = readApp13(s.payload);
        if (iim) meta.iptc = readIptc(iim);
      }
    }
  } else if (format === "png") {
    for (const c of pngChunks(b)) {
      if (c.type === "eXIf") meta.tree = parseTiff(c.data);
      else if (c.type === "iTXt" || c.type === "tEXt") {
        const text = decoder.decode(c.data);
        const keyword = text.slice(0, text.indexOf("\u0000"));
        if (keyword === "XML:com.adobe.xmp") {
          const raw = c.type === "iTXt" ? text.slice(text.indexOf("\u0000\u0000\u0000") + 3) : text.slice(text.indexOf("\u0000") + 1);
          meta.xmp = raw;
        }
      }
    }
  } else if (format === "webp") {
    for (const c of webpChunks(b)) {
      if (c.fourcc === "EXIF") {
        const data = startsWith(c.data, [0x45, 0x78, 0x69, 0x66, 0, 0]) ? c.data.subarray(6) : c.data;
        meta.tree = parseTiff(data);
      } else if (c.fourcc === "XMP ") {
        meta.xmp = decoder.decode(c.data);
      }
    }
  } else if (format === "tiff") {
    meta.tree = parseTiff(b);
    if (meta.tree) {
      const iim = findEntry(meta.tree.ifd0, 0x83bb);
      if (iim) meta.iptc = readIptc(iim.bytes);
      const packet = findEntry(meta.tree.ifd0, 0x02bc);
      if (packet) meta.xmp = decoder.decode(packet.bytes);
    }
  }
  return meta;
}

/* ------------------------------------------------------------- field values */

function normaliseDate(input: string): string {
  const v = input.trim();
  const m = v.match(/^(\d{4})[-:/](\d{1,2})[-:/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return v;
  const pad = (s: string) => s.padStart(2, "0");
  return `${m[1]}:${pad(m[2])}:${pad(m[3])} ${pad(m[4] || "0")}:${pad(m[5] || "00")}:${pad(m[6] || "00")}`;
}

function showDate(v: string): string {
  const m = v.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return v;
  return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}`;
}

function normalise(key: string, value: string): string {
  const v = value.trim();
  if (DATE_FIELDS.has(key)) return normaliseDate(v);
  if (key === "gps.latitude" || key === "gps.longitude") {
    const n = Number(v.replace(/[^\d.+-]/g, ""));
    return Number.isFinite(n) ? n.toFixed(6) : v;
  }
  if (key === "gps.altitude") {
    const n = Number(v.replace(/[^\d.+-]/g, ""));
    return Number.isFinite(n) ? String(Math.round(n)) : v;
  }
  return v;
}

function readExif(f: FieldDef, tree: TiffTree | null): string {
  if (!f.exif || !tree) return "";
  const list = f.exif.block === "exif" ? tree.exif : f.exif.block === "gps" ? tree.gps : tree.ifd0;
  const e = findEntry(list, f.exif.tag);
  if (!e) return "";
  if (f.exif.type === "ascii") return asciiValue(e);
  if (f.exif.type === "coord") {
    const r = rationals(e);
    if (!r.length) return "";
    const ref = f.exif.refTag ? asciiValue(findEntry(list, f.exif.refTag)).toUpperCase() : "";
    let deg = r[0] + (r[1] || 0) / 60 + (r[2] || 0) / 3600;
    if (ref === "S" || ref === "W") deg = -deg;
    return deg.toFixed(6);
  }
  if (f.exif.type === "altitude") {
    const r = rationals(e);
    if (!r.length) return "";
    const ref = numbers(findEntry(tree.gps, 5));
    return (ref.length && ref[0] === 1 ? -r[0] : r[0]).toFixed(1);
  }
  const n = numbers(e);
  return n.length ? String(n[0]) : "";
}

function firstOf(v: string | string[] | undefined): string {
  if (!v) return "";
  return Array.isArray(v) ? v[0] || "" : v;
}

export function readValues(meta: Meta): Record<string, string> {
  const out: Record<string, string> = {};
  const xmp = meta.xmp ? readXmp(meta.xmp) : {};
  for (const f of FIELDS) {
    let value = readExif(f, meta.tree);
    if (!value && f.iptc && meta.iptc[`2:${f.iptc}`]) value = meta.iptc[`2:${f.iptc}`];
    if (!value && f.xmp) value = firstOf(xmp[f.xmp]);
    if (value) out[f.key] = DATE_FIELDS.has(f.key) ? showDate(value) : value;
  }
  return out;
}

function setExif(tree: TiffTree, f: FieldDef, value: string | null): void {
  const src = f.exif;
  if (!src) return;
  const list = src.block === "exif" ? tree.exif : src.block === "gps" ? tree.gps : tree.ifd0;
  const done = (next: TiffEntry[]) => {
    if (src.block === "exif") tree.exif = next;
    else if (src.block === "gps") tree.gps = next;
    else tree.ifd0 = next;
  };
  if (value === null || value === "") {
    let next = dropEntry(list, src.tag);
    if (src.refTag) next = dropEntry(next, src.refTag);
    done(next);
    return;
  }
  if (src.type === "coord") {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    const abs = Math.abs(n);
    const deg = Math.floor(abs);
    const min = Math.floor((abs - deg) * 60);
    const sec = (abs - deg) * 60 - min;
    const pairs: [number, number][] = [
      [deg, 1],
      [min, 1],
      [Math.round(sec * 10000), 10000],
    ];
    let next = putEntry(list, rationalEntry(src.tag, pairs));
    if (src.refTag) {
      const ref = src.block === "gps" && src.tag === 4 ? (n < 0 ? "W" : "E") : n < 0 ? "S" : "N";
      next = putEntry(next, asciiEntry(src.refTag, ref));
    }
    done(next);
    return;
  }
  if (src.type === "altitude") {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    let next = putEntry(tree.gps, rationalEntry(src.tag, [[Math.round(Math.abs(n) * 100), 100]]));
    next = putEntry(next, byteEntry(5, n < 0 ? 1 : 0));
    tree.gps = next;
    return;
  }
  if (src.type === "short") done(putEntry(list, shortEntrySafe(src.tag, Number(value) || 0)));
  else if (src.type === "long") done(putEntry(list, longEntry(src.tag, Number(value) || 0)));
  else done(putEntry(list, asciiEntry(src.tag, value)));
}

function shortEntrySafe(tag: number, value: number): TiffEntry {
  const e = byteEntry(tag, 0);
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return { ...e, type: 3, count: 1, bytes };
}

function applyValues(meta: Meta, values: Record<string, string | null>): void {
  if (!meta.tree) meta.tree = blankTree();
  const tree = meta.tree;
  const xmpValues: Record<string, string | null> = {};
  for (const key of Object.keys(values)) {
    const f = FIELD_BY_KEY[key];
    if (!f) continue;
    const value = values[key];
    if (f.exif) setExif(tree, f, value);
    if (f.iptc) {
      const tag = `2:${f.iptc}`;
      if (value === null || value === "") delete meta.iptc[tag];
      else meta.iptc[tag] = value;
    }
    if (f.xmp) xmpValues[f.xmp] = value === null || value === "" ? null : value;
  }
  if (Object.keys(xmpValues).length) {
    let base = meta.xmp && meta.xmp.indexOf("<?xpacket") !== -1 ? meta.xmp : emptyPacket();
    for (const name of Object.keys(xmpValues)) base = setXmpProperty(base, name, xmpValues[name]);
    meta.xmp = base;
  }
}

/* ---------------------------------------------------------------- containers */

function jpegSegment(marker: number, payload: Uint8Array): Uint8Array {
  const len = payload.length + 2;
  const out = new Uint8Array(4 + payload.length);
  out[0] = 0xff;
  out[1] = marker;
  out[2] = (len >> 8) & 0xff;
  out[3] = len & 0xff;
  out.set(payload, 4);
  return out;
}

function photoshopPayload(meta: Meta): Uint8Array | null {
  const iim = Object.keys(meta.iptc).length ? buildIptc(meta.iptc) : null;
  const out = iim && iim.length ? writeApp13(iim) : null;
  return out && out.length ? out : null;
}

function writeJpeg(b: Uint8Array, meta: Meta): Uint8Array {
  const { segments, tail } = readJpeg(b);
  const keep = segments.filter((s) => {
    if (s.marker === 0xe1 && startsWith(s.payload, [0x45, 0x78, 0x69, 0x66, 0, 0])) return false;
    if (s.marker === 0xe1 && startsWith(s.payload, Array.from(XMP_HEAD))) return false;
    if (s.marker === 0xed && startsWith(s.payload, [0x50, 0x68, 0x6f, 0x74, 0x6f, 0x73, 0x68, 0x6f, 0x70])) return false;
    return true;
  });
  const app0 = keep.filter((s) => s.marker === 0xe0);
  const rest = keep.filter((s) => s.marker !== 0xe0);
  const parts: Uint8Array[] = [new Uint8Array([0xff, 0xd8])];
  for (const s of app0) parts.push(b.subarray(s.start, s.end));
  if (meta.tree && (meta.tree.ifd0.length || meta.tree.exif.length || meta.tree.gps.length)) {
    parts.push(jpegSegment(0xe1, concat([new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0]), buildTiff(meta.tree)])));
  }
  if (meta.xmp) parts.push(jpegSegment(0xe1, concat([XMP_HEAD, utf8.encode(meta.xmp)])));
  const photoshop = photoshopPayload(meta);
  if (photoshop) parts.push(jpegSegment(0xed, photoshop));
  for (const s of rest) parts.push(b.subarray(s.start, s.end));
  parts.push(b.subarray(tail));
  return concat(parts);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function itxtChunk(keyword: string, text: string): Uint8Array {
  const head = concat([utf8.encode(keyword), new Uint8Array([0, 0, 0, 0, 0])]);
  return pngChunk("iTXt", concat([head, utf8.encode(text)]));
}

function writePng(b: Uint8Array, meta: Meta): Uint8Array {
  const chunks = pngChunks(b);
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  for (const c of chunks) {
    if (c.type === "eXIf") continue;
    if (c.type === "iTXt" || c.type === "tEXt") {
      const keyword = decoder.decode(c.data).split("\u0000")[0];
      if (keyword === "XML:com.adobe.xmp" || keyword === "Raw profile type exif") continue;
    }
    parts.push(b.subarray(c.start - 8, c.end + 4));
    if (c.type === "IHDR") {
      if (meta.tree && (meta.tree.ifd0.length || meta.tree.exif.length || meta.tree.gps.length)) {
        parts.push(pngChunk("eXIf", buildTiff(meta.tree)));
      }
      if (meta.xmp) parts.push(itxtChunk("XML:com.adobe.xmp", meta.xmp));
    }
  }
  return concat(parts);
}

function writeWebp(b: Uint8Array, meta: Meta): Uint8Array {
  const chunks = webpChunks(b);
  const keep = chunks.filter((c) => c.fourcc !== "EXIF" && c.fourcc !== "XMP " && c.fourcc !== "VP8X");
  const [width, height] = webpSize(b);
  const existing = chunks.find((c) => c.fourcc === "VP8X");
  let flags = existing ? existing.data[0] : 0;
  const hasTree = !!(meta.tree && (meta.tree.ifd0.length || meta.tree.exif.length || meta.tree.gps.length));
  flags = hasTree ? flags | 0x08 : flags & ~0x08;
  flags = meta.xmp ? flags | 0x04 : flags & ~0x04;
  const vp8x = new Uint8Array(10);
  vp8x[0] = flags;
  vp8x[4] = (width - 1) & 0xff;
  vp8x[5] = ((width - 1) >> 8) & 0xff;
  vp8x[6] = ((width - 1) >> 16) & 0xff;
  vp8x[7] = (height - 1) & 0xff;
  vp8x[8] = ((height - 1) >> 8) & 0xff;
  vp8x[9] = ((height - 1) >> 16) & 0xff;
  const riffChunk = (fourcc: string, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(8 + data.length + (data.length % 2));
    for (let i = 0; i < 4; i++) out[i] = fourcc.charCodeAt(i);
    new DataView(out.buffer).setUint32(4, data.length, true);
    out.set(data, 8);
    return out;
  };
  const parts: Uint8Array[] = [new Uint8Array([0x52, 0x49, 0x46, 0x46]), new Uint8Array(4), new Uint8Array([0x57, 0x45, 0x42, 0x50])];
  parts.push(riffChunk("VP8X", vp8x));
  for (const c of keep) parts.push(b.subarray(c.start - 8, c.end + (c.end - c.start) % 2));
  if (hasTree) parts.push(riffChunk("EXIF", buildTiff(meta.tree as TiffTree)));
  if (meta.xmp) parts.push(riffChunk("XMP ", utf8.encode(meta.xmp)));
  const body = concat(parts);
  new DataView(body.buffer, body.byteOffset, body.byteLength).setUint32(4, body.length - 8, true);
  return body;
}

function writeTiff(b: Uint8Array, meta: Meta): Uint8Array {
  const tree = meta.tree as TiffTree;
  if (meta.xmp) {
    const xmpBytes = utf8.encode(meta.xmp);
    tree.ifd0 = putEntry(tree.ifd0, { tag: 0x02bc, type: 1, count: xmpBytes.length, bytes: xmpBytes });
  }
  if (Object.keys(meta.iptc).length) {
    const iim = buildIptc(meta.iptc);
    tree.ifd0 = putEntry(tree.ifd0, { tag: 0x83bb, type: 1, count: iim.length, bytes: iim });
  } else {
    tree.ifd0 = dropEntry(tree.ifd0, 0x83bb);
  }
  const base = b.length;
  const block = buildTiff(tree, base);
  const out = new Uint8Array(base + block.length);
  out.set(b);
  out.set(block, base);
  const le = b[0] === 0x49;
  new DataView(out.buffer).setUint32(4, base + 8, le);
  return out;
}

function serialise(b: Uint8Array, format: Format, meta: Meta): Uint8Array {
  if (format === "jpeg") return writeJpeg(b, meta);
  if (format === "png") return writePng(b, meta);
  if (format === "webp") return writeWebp(b, meta);
  return writeTiff(b, meta);
}

/* ------------------------------------------------------------------- public */

export interface ReadResult {
  facts: PhotoFacts;
  values: Record<string, string>;
  note?: string;
}

export function readPhoto(b: Uint8Array, _name?: string): ReadResult {
  const format = detectFormat(b);
  const facts = factsOf(b, format);
  if (!facts.writable) {
    const note =
      format === "heic" || format === "avif" || format === "raw"
        ? READ_ONLY_FORMATS.find((r) => r.label === FORMAT_LABEL[format])?.note ?? ""
        : "";
    return { facts, values: {}, note };
  }
  const meta = readMeta(b, format);
  return { facts, values: readValues(meta) };
}

export interface Change {
  key: string;
  label: string;
  from: string;
  to: string;
}

export interface EditResult {
  bytes: Uint8Array;
  facts: PhotoFacts;
  changes: Change[];
  missing: string[];
  verified: boolean;
  warnings: string[];
}

export function editPhoto(b: Uint8Array, set: Record<string, string>, remove: string[]): EditResult {
  const format = detectFormat(b);
  const before = factsOf(b, format);
  if (!before.writable) {
    const error = new Error("read-only-format");
    (error as Error & { code?: string }).code = "read-only-format";
    throw error;
  }
  const meta = readMeta(b, format);
  const oldValues = readValues(meta);
  const values: Record<string, string | null> = {};
  for (const key of Object.keys(set)) values[key] = set[key];
  for (const key of remove) values[key] = null;
  applyValues(meta, values);
  const bytes = serialise(b, format, meta);

  const after = readMeta(bytes, format);
  const afterValues = readValues(after);
  const missing: string[] = [];
  const changes: Change[] = [];
  const wanted = Object.keys(values);
  for (const key of wanted) {
    const f = FIELD_BY_KEY[key];
    if (!f) continue;
    const target = values[key];
    const landed = afterValues[key] || "";
    if (target === null) {
      if (landed) missing.push(key);
    } else if (normalise(key, landed) !== normalise(key, target)) {
      missing.push(key);
    }
    const from = oldValues[key] || "";
    const to = target === null ? "" : target;
    if (from !== to) changes.push({ key, label: f.label, from, to });
  }
  return {
    bytes,
    facts: factsOf(bytes, format),
    changes,
    missing,
    verified: missing.length === 0,
    warnings: missing.length ? ["Some fields did not read back from the saved file."] : [],
  };
}

export function outputName(name: string, facts: PhotoFacts): string {
  const base = name.replace(/\.[^.]+$/, "") || "photo";
  return `${base}-edited.${facts.extension}`;
}

export { FIELD_BY_KEY, FIELDS, SENSITIVE_FIELDS, SWEEP_FIELDS, WRITABLE_FORMATS, READ_ONLY_FORMATS };
export { TAG_EXIF_IFD, TAG_GPS_IFD };
