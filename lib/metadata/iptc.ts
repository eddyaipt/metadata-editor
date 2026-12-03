// IPTC IIM: the "IIM" block Photoshop stores in a JPEG's APP13 segment and in
// a TIFF's tag 0x83BB. Datasets are keyed "2:80" (record 2, dataset 80).

export type Iptc = Record<string, string>;

const utf8 = new TextDecoder("latin1");
const enc = new TextEncoder();

/** Pull the raw IIM bytes out of a Photoshop APP13 payload (8BIM resources). */
export function readApp13(payload: Uint8Array | null): Uint8Array | null {
  if (!payload || payload.length < 14) return null;
  const head = String.fromCharCode(...payload.subarray(0, 13));
  if (!head.startsWith("Photoshop 3.0")) return null;
  let p = 14;
  while (p + 12 <= payload.length) {
    if (String.fromCharCode(...payload.subarray(p, p + 4)) !== "8BIM") return null;
    const id = (payload[p + 4] << 8) | payload[p + 5];
    const nameLen = payload[p + 6];
    let q = p + 7 + nameLen;
    if ((1 + nameLen) % 2 === 1) q += 1;
    if (q + 4 > payload.length) return null;
    const size = (payload[q] << 24) | (payload[q + 1] << 16) | (payload[q + 2] << 8) | payload[q + 3];
    const start = q + 4;
    if (size < 0 || start + size > payload.length) return null;
    if (id === 0x0404) return payload.subarray(start, start + size);
    p = start + size + (size % 2);
  }
  return null;
}

/** Wrap raw IIM bytes in a Photoshop APP13 payload (one 8BIM resource). */
export function writeApp13(iim: Uint8Array): Uint8Array {
  const header = enc.encode("Photoshop 3.0\0");
  const head = new Uint8Array(header.length + 12);
  head.set(header, 0);
  const at = header.length;
  head.set(enc.encode("8BIM"), at);
  head[at + 4] = 0x04;
  head[at + 5] = 0x04;
  head[at + 6] = 0;
  head[at + 7] = 0;
  new DataView(head.buffer).setUint32(at + 8, iim.length, false);
  const out = new Uint8Array(head.length + iim.length + (iim.length % 2));
  out.set(head, 0);
  out.set(iim, head.length);
  return out;
}

export function readIptc(iim: Uint8Array | null | undefined): Iptc {
  const out: Iptc = {};
  if (!iim) return out;
  let p = 0;
  while (p + 5 <= iim.length) {
    if (iim[p] !== 0x1c) { p++; continue; }
    const record = iim[p + 1];
    const dataset = iim[p + 2];
    const size = (iim[p + 3] << 8) | iim[p + 4];
    const start = p + 5;
    if (start + size > iim.length) break;
    const value = utf8.decode(iim.subarray(start, start + size)).trim();
    const key = `${record}:${dataset}`;
    out[key] = out[key] ? `${out[key]}, ${value}` : value;
    p = start + size;
  }
  return out;
}

export function buildIptc(values: Iptc): Uint8Array {
  const chunks: Uint8Array[] = [];
  for (const [key, raw] of Object.entries(values)) {
    const [r, d] = key.split(":").map(Number);
    if (!r || !d || !raw) continue;
    for (const part of d === 25 ? raw.split(/[,;]\s*/).filter(Boolean) : [raw]) {
      const bytes = enc.encode(part);
      const head = new Uint8Array([0x1c, r, d, (bytes.length >> 8) & 0xff, bytes.length & 0xff]);
      chunks.push(head, bytes);
    }
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
