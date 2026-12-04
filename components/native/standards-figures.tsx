// The /metadata-standards/ page's one picture: the same JPEG's blocks before and
// after a visitor's own goal (GPS removed, copyright kept). It is drawn in the
// site's own tokens, not a screenshot, so it stays readable at phone width.
// Values that would identify the exact date or coordinates are left out, as the
// copy beside it says.

type BlockRow = { block: string; field: string; before: string; after: string };

const ROWS: BlockRow[] = [
  { block: "EXIF", field: "GPS latitude / longitude", before: "Present", after: "Removed" },
  { block: "EXIF", field: "Camera make and model", before: "Present", after: "Untouched" },
  { block: "EXIF", field: "Date taken", before: "Present", after: "Kept" },
  { block: "IPTC (IIM)", field: "Copyright notice", before: "Present", after: "Still present" },
  { block: "IPTC (IIM)", field: "Caption and keywords", before: "Present", after: "Unchanged" },
  { block: "XMP", field: "GPS coordinates", before: "Absent", after: "Absent" },
  { block: "XMP", field: "Copyright (dc:rights)", before: "Present", after: "Still present" },
  { block: "C2PA", field: "Provenance manifest", before: "Absent", after: "Absent" },
];

function tone(value: string): string {
  if (value === "Removed") return "fig-value fig-value--removed";
  if (value === "Absent") return "fig-value fig-value--absent";
  return "fig-value";
}

function Lane({ caption, side }: { caption: string; side: "before" | "after" }) {
  return (
    <div className="fig-lane" data-side={side}>
      <h3 className="fig-lane-title fig-lane-title--sr">{caption}</h3>
      <ul className="fig-rows">
        {ROWS.map((row) => {
          const value = side === "before" ? row.before : row.after;
          return (
            <li key={`${row.block}-${row.field}`}>
              <span className="fig-block">{row.block}</span>
              <span className="fig-field">{row.field}</span>
              <span className={tone(value)}>{value}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function BeforeAfterFigure() {
  return (
    <figure className="standards-figure">
      <div className="fig-lanes">
        <Lane caption="Before: as the phone saved it" side="before" />
        <Lane caption="After: GPS removed, copyright kept" side="after" />
      </div>
      <figcaption>
        The same JPEG read twice. The EXIF GPS fields are gone; the copyright notice is still in
        IPTC (IIM) and in XMP, so a reader that checks either block still finds it.
      </figcaption>
    </figure>
  );
}
