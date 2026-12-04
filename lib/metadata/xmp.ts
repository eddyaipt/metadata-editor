// XMP packets are RDF/XML. This module patches the handful of properties the
// editor writes and leaves every other property in the packet untouched, so a
// camera's own XMP survives the edit.

export type Xmp = Record<string, string>;

const NS = {
  rdf: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  dc: "http://purl.org/dc/elements/1.1/",
  xmp: "http://ns.adobe.com/xap/1.0/",
  xmpRights: "http://ns.adobe.com/xap/1.0/rights/",
  photoshop: "http://ns.adobe.com/photoshop/1.0/",
  tiff: "http://ns.adobe.com/tiff/1.0/",
  exif: "http://ns.adobe.com/exif/1.0/",
};

const ARRAYED = new Set(["dc:subject", "dc:creator", "dc:title", "dc:description", "dc:rights"]);

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

export function isXmpPacket(s: string): boolean {
  return s.includes("<?xpacket") || s.includes("<x:xmpmeta") || s.includes("rdf:RDF");
}

export function emptyPacket(): string {
  const ns = Object.entries(NS)
    .filter(([k]) => k !== "rdf")
    .map(([k, v]) => ` xmlns:${k}="${v}"`)
    .join("");
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="${NS.rdf}">
<rdf:Description rdf:about=""${ns}>
</rdf:Description>
</rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

function propPattern(name: string): { attr: RegExp; element: RegExp } {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return {
    attr: new RegExp(`\\s${n}="([^"]*)"`),
    element: new RegExp(`<${n}(\\s[^>]*)?>([\\s\\S]*?)</${n}>`),
  };
}

function innerText(inner: string): string {
  const items = Array.from(inner.matchAll(/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/g)).map((m) => unescapeXml(m[1].trim()));
  if (items.length) return items.join(", ");
  return unescapeXml(inner.replace(/<[^>]+>/g, "").trim());
}

export function readXmp(packet: string): Xmp {
  const out: Xmp = {};
  if (!packet) return out;
  // The properties live inside <rdf:Description>; drop the wrappers so the
  // property regex below can see them instead of swallowing the whole block.
  const flat = packet.replace(/<\/?x:xmpmeta\b[^>]*>/g, "").replace(/<\/?rdf:RDF\b[^>]*>/g, "").replace(/<\/?rdf:Description\b[^>]*>/g, "");
  const re = /<([A-Za-z0-9]+:[A-Za-z0-9]+)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(flat))) {
    if (m[1] === "rdf:li" || m[1] === "rdf:Description" || m[1] === "rdf:Alt" || m[1] === "rdf:Bag" || m[1] === "rdf:Seq") continue;
    const v = innerText(m[2]);
    if (v) out[m[1]] = v;
  }
  const attrRe = /<rdf:Description\b([^>]*)>/g;
  while ((m = attrRe.exec(packet))) {
    const attrs = m[1];
    const a = /([A-Za-z0-9]+:[A-Za-z0-9]+)="([^"]*)"/g;
    let x: RegExpExecArray | null;
    while ((x = a.exec(attrs))) {
      if (x[1] === "rdf:about") continue;
      out[x[1]] = unescapeXml(x[2]);
    }
  }
  return out;
}

export function readXmpValue(packet: string, name: string): string {
  return readXmp(packet)[name] || "";
}

function buildProp(name: string, value: string): string {
  if (ARRAYED.has(name)) {
    const items = name === "dc:subject" ? value.split(/[,;]\s*/).filter(Boolean) : [value];
    const container = name === "dc:subject" ? "rdf:Bag" : name === "dc:creator" ? "rdf:Seq" : "rdf:Alt";
    const li = items
      .map((it) => (container === "rdf:Alt" ? `<rdf:li xml:lang="x-default">${escapeXml(it)}</rdf:li>` : `<rdf:li>${escapeXml(it)}</rdf:li>`))
      .join("");
    return `<${name}><${container}>${li}</${container}></${name}>`;
  }
  return `<${name}>${escapeXml(value)}</${name}>`;
}

/** Set (or remove, with null) one property, keeping the rest of the packet. */
export function setXmpProperty(packet: string, name: string, value: string | null): string {
  const base = isXmpPacket(packet) ? packet : emptyPacket();
  const { attr, element } = propPattern(name);
  const attrMatch = base.match(attr);
  if (attrMatch) {
    return value === null ? base.replace(attrMatch[0], "") : base.replace(attrMatch[0], ` ${name}="${escapeXml(value)}"`);
  }
  const elMatch = base.match(element);
  if (elMatch) {
    return value === null ? base.replace(elMatch[0], "") : base.replace(elMatch[0], buildProp(name, value));
  }
  if (value === null || !value) return base;
  const close = base.indexOf("</rdf:Description>");
  if (close === -1) return base;
  return base.slice(0, close) + buildProp(name, value) + base.slice(close);
}
