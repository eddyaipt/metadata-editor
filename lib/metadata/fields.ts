// The fields this editor knows, the three metadata blocks they live in
// (EXIF, IPTC IIM, XMP) and which ones a privacy sweep ticks by default.

export type FieldGroupId = "privacy" | "rights" | "source";

export interface ExifSource {
  block: "ifd0" | "exif" | "gps";
  tag: number;
  type: "ascii" | "short" | "long" | "rational" | "coord" | "altitude";
  /** Tag holding the hemisphere/altitude reference when the value is a coord. */
  refTag?: number;
}

export interface FieldDef {
  key: string;
  label: string;
  group: FieldGroupId;
  /** Internal tag shown beside the friendly name in the Add field picker. */
  tag: string;
  exif?: ExifSource;
  iptc?: number;
  xmp?: string;
  /** Ticked by default when a visitor runs the privacy sweep. */
  sweep?: boolean;
  /** Part of the "clear these first" default selection. */
  sensitive?: boolean;
  /** The short name the add-field picker inputs carry (matches common speech, e.g. "Copyright"). */
  sample?: string;
}

export const FIELD_GROUPS: { id: FieldGroupId; title: string; hint: string }[] = [
  { id: "privacy", title: "Privacy", hint: "Where and when the shot was taken, and which camera made it." },
  { id: "rights", title: "Rights", hint: "Who made it, what may be done with it, and how it is described." },
  { id: "source", title: "Provenance", hint: "The software that wrote the file and what it records about its origin." },
];

export const FIELDS: FieldDef[] = [
  { key: "gps.latitude", label: "GPS latitude", group: "privacy", tag: "EXIF GPS:GPSLatitude", sweep: true, sensitive: true, exif: { block: "gps", tag: 2, type: "coord", refTag: 1 } },
  { key: "gps.longitude", label: "GPS longitude", group: "privacy", tag: "EXIF GPS:GPSLongitude", sweep: true, sensitive: true, exif: { block: "gps", tag: 4, type: "coord", refTag: 3 } },
  { key: "gps.altitude", label: "GPS altitude", group: "privacy", tag: "EXIF GPS:GPSAltitude", sweep: true, sensitive: true, exif: { block: "gps", tag: 6, type: "altitude" } },
  { key: "exif.make", label: "Camera make", group: "privacy", tag: "EXIF IFD0:Make (0x010F)", sweep: true, sensitive: true, exif: { block: "ifd0", tag: 0x010f, type: "ascii" }, xmp: "tiff:Make" },
  { key: "exif.model", label: "Camera model", group: "privacy", tag: "EXIF IFD0:Model (0x0110)", sweep: true, sensitive: true, exif: { block: "ifd0", tag: 0x0110, type: "ascii" }, xmp: "tiff:Model" },
  { key: "exif.serial", label: "Body serial number", group: "privacy", tag: "EXIF Exif:BodySerialNumber (0xA431)", sweep: true, sensitive: true, exif: { block: "exif", tag: 0xa431, type: "ascii" }, xmp: "exif:BodySerialNumber" },
  { key: "exif.lens", label: "Lens model", group: "privacy", tag: "EXIF Exif:LensModel (0xA434)", sensitive: true, exif: { block: "exif", tag: 0xa434, type: "ascii" }, xmp: "exif:LensModel" },
  { key: "exif.software", label: "Software", group: "source", tag: "EXIF IFD0:Software (0x0131)", sweep: true, sensitive: true, exif: { block: "ifd0", tag: 0x0131, type: "ascii" }, xmp: "xmp:CreatorTool" },
  { key: "source.iptcDigest", label: "IPTC digest (XMP)", group: "source", tag: "XMP photoshop:LegacyIPTCDigest", xmp: "photoshop:LegacyIPTCDigest" },
  { key: "date.original", label: "Date taken", group: "privacy", tag: "EXIF Exif:DateTimeOriginal (0x9003)", sweep: true, sensitive: true, exif: { block: "exif", tag: 0x9003, type: "ascii" }, xmp: "exif:DateTimeOriginal" },
  { key: "date.digitized", label: "Date digitised", group: "privacy", tag: "EXIF Exif:CreateDate (0x9004)", sweep: true, sensitive: true, exif: { block: "exif", tag: 0x9004, type: "ascii" }, xmp: "xmp:CreateDate" },
  { key: "date.modified", label: "Date modified", group: "privacy", tag: "EXIF IFD0:DateTime (0x0132)", sweep: true, sensitive: true, exif: { block: "ifd0", tag: 0x0132, type: "ascii" }, xmp: "xmp:ModifyDate" },
  { key: "rights.artist", label: "Creator / artist", group: "rights", tag: "EXIF IFD0:Artist + IPTC 2:80 + XMP dc:creator", exif: { block: "ifd0", tag: 0x013b, type: "ascii" }, iptc: 80, xmp: "dc:creator" },
  { key: "rights.copyright", label: "Copyright notice", group: "rights", tag: "EXIF IFD0:Copyright + IPTC 2:116 + XMP dc:rights", sample: "Copyright", exif: { block: "ifd0", tag: 0x8298, type: "ascii" }, iptc: 116, xmp: "dc:rights" },
  { key: "rights.credit", label: "Credit line", group: "rights", tag: "IPTC 2:110 + XMP photoshop:Credit", iptc: 110, xmp: "photoshop:Credit" },
  { key: "rights.bylineTitle", label: "By-line title", group: "rights", tag: "IPTC 2:85 + XMP photoshop:AuthorsPosition", iptc: 85, xmp: "photoshop:AuthorsPosition" },
  { key: "rights.usage", label: "Usage terms", group: "rights", tag: "XMP xmpRights:UsageTerms", xmp: "xmpRights:UsageTerms" },
  { key: "rights.webStatement", label: "Rights web page", group: "rights", tag: "XMP xmpRights:WebStatement", xmp: "xmpRights:WebStatement" },
  { key: "context.description", label: "Description", group: "rights", tag: "EXIF IFD0:ImageDescription + IPTC 2:120 + XMP dc:description", exif: { block: "ifd0", tag: 0x010e, type: "ascii" }, iptc: 120, xmp: "dc:description" },
  { key: "context.title", label: "Title", group: "rights", tag: "IPTC 2:5 + XMP dc:title", iptc: 5, xmp: "dc:title" },
  { key: "context.keywords", label: "Keywords", group: "rights", tag: "IPTC 2:25 + XMP dc:subject", iptc: 25, xmp: "dc:subject" },
  { key: "context.city", label: "City", group: "privacy", tag: "IPTC 2:90 + XMP photoshop:City", iptc: 90, xmp: "photoshop:City" },
  { key: "context.country", label: "Country", group: "privacy", tag: "IPTC 2:101 + XMP photoshop:Country", iptc: 101, xmp: "photoshop:Country" },
];

export const FIELD_BY_KEY: Record<string, FieldDef> = Object.fromEntries(
  FIELDS.map((f) => [f.key, f]),
);

/** Fields a visitor gets on arrival: the usual ones, not all 22. */
export const DEFAULT_KEEP = [
  "rights.artist",
  "rights.copyright",
  "rights.credit",
  "context.description",
  "context.title",
  "context.keywords",
  "exif.make",
  "exif.model",
  "exif.software",
  "date.original",
  "gps.latitude",
  "gps.longitude",
];

export const SWEEP_FIELDS = FIELDS.filter((f) => f.sweep).map((f) => f.key);

export const SENSITIVE_FIELDS = FIELDS.filter((f) => f.sensitive).map((f) => f.key);

export const WRITABLE_FORMATS = ["JPEG", "PNG", "WebP", "TIFF"];

export const READ_ONLY_FORMATS = [
  { label: "HEIC", note: "iPhone HEIC is read only — the fields show, but this browser editor cannot write it back." },
  { label: "AVIF", note: "AVIF is read only — the fields show, but this browser editor cannot write it back." },
  { label: "RAW", note: "Camera RAW (DNG, CR2, NEF, ARW) is read only — the fields show, but this browser editor cannot write it back." },
];

export const DATE_FIELDS = new Set(["date.original", "date.digitized", "date.modified"]);

/**
 * A typed value the writer can store, but that is uncertain or outside the
 * range photographers normally use. The editor warns and still lets the
 * visitor save. Only a corrupt file or an unsupported format stops the tool.
 */
export function fieldAdvisory(key: string, value: string): { warning: string; suggestion: string } | null {
  const raw = value.trim();
  if (!raw) return null;
  if (key === "gps.latitude" || key === "gps.longitude") {
    const n = Number(raw);
    const limit = key === "gps.latitude" ? 90 : 180;
    const name = key === "gps.latitude" ? "Latitude" : "Longitude";
    if (!Number.isFinite(n)) {
      return {
        warning: `${name} is not a decimal number, so the written coordinate may not place the photo.`,
        suggestion: `Use a decimal degree between ${key === "gps.latitude" ? "-90 and 90" : "-180 and 180"}, such as ${key === "gps.latitude" ? "37.7749" : "-122.4194"}. The editor will still write the text you typed.`,
      };
    }
    if (Math.abs(n) > limit) {
      return {
        warning: `${name} ${raw} is outside the range the earth uses (−${limit} to ${limit}). A map may place the photo nowhere, or wrap it.`,
        suggestion: `A usable ${name.toLowerCase()} stays between −${limit} and ${limit}. The editor will still write ${raw}.`,
      };
    }
    return null;
  }
  if (key === "gps.altitude") {
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      return {
        warning: "Altitude is not a number, so the written height may not read as metres.",
        suggestion: "Use metres above sea level, such as 12. The editor will still write the text you typed.",
      };
    }
    if (n < -500 || n > 9000) {
      return {
        warning: `Altitude ${raw} m is outside the range cameras usually record (about −500 m to 9,000 m). A viewer may show a height that does not match the place.`,
        suggestion: "Use metres above sea level for the place the photo was taken. The editor will still write this number.",
      };
    }
    return null;
  }
  if (DATE_FIELDS.has(key)) {
    if (!/^\d{4}:\d{2}:\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(raw) && !/^\d{4}-\d{2}-\d{2}/.test(raw)) {
      return {
        warning: "This date is not in a form most cameras and viewers expect, so another program may show it blank or unchanged.",
        suggestion: "Use YYYY:MM:DD HH:MM:SS, for example 2024:06:01 14:30:00. The editor will still write the text you typed.",
      };
    }
    return null;
  }
  if (key === "exif.software" && raw.length > 64) {
    return {
      warning: "Software names longer than about 64 characters are often cut off by other programs.",
      suggestion: "A short tool name, such as Metadata Editor, reads reliably. The editor will still write the full text.",
    };
  }
  if (raw.length > 2000) {
    return {
      warning: "This value is very long. Some programs truncate IPTC text around 2,000 characters, so the saved copy may not show all of it.",
      suggestion: "Shorten it if another program has to read the whole line. The editor will still write what you typed.",
    };
  }
  return null;
}
