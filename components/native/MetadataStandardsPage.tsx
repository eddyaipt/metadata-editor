import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import {
  BackToTool,
  Faq,
  PageHero,
  Sections,
  pageBody,
  type PageTable,
} from "./page-parts.tsx";
import { BeforeAfterFigure } from "./standards-figures.tsx";

// The comparison page: which block of a JPEG holds which fact, who reads it and
// what to edit or delete. The words are content/metadata-standards.json, in its
// order; the field table is structure under its own section, as the page's
// "Typical fields" copy says, and the code that follows the copy is code.

type MetadataStandardsPageProps = { config: SiteConfig; content?: unknown };

// The usual home of each field across the three blocks. A dash is "not the
// usual home", word for word what the section's own copy promises.
const FIELD_TABLE: PageTable = {
  head: ["Field", "EXIF", "IPTC (IIM)", "XMP", "C2PA"],
  rows: [
    ["Camera make and model", "Make, Model", "—", "tiff:Make, tiff:Model", "—"],
    ["Lens", "LensModel", "—", "aux:Lens", "—"],
    ["Date and time taken", "DateTimeOriginal", "DateCreated", "photoshop:DateCreated", "—"],
    ["Exposure, aperture, ISO", "ExposureTime, FNumber, ISOSpeedRatings", "—", "exif:ExposureTime, exif:FNumber, exif:ISOSpeedRatings", "—"],
    ["Orientation", "Orientation", "—", "tiff:Orientation", "—"],
    ["GPS coordinates", "GPSLatitude, GPSLongitude", "—", "exif:GPSLatitude, exif:GPSLongitude", "—"],
    ["Caption / description", "ImageDescription", "Caption-Abstract", "dc:description", "—"],
    ["Keywords", "—", "Keywords", "dc:subject", "—"],
    ["Creator / by-line", "Artist", "By-line", "dc:creator", "—"],
    ["Copyright notice", "Copyright", "CopyrightNotice", "dc:rights", "—"],
    ["Credit and usage terms", "—", "Credit, RightsUsageTerms", "photoshop:Credit, xmpRights:UsageTerms", "—"],
    ["Embedded thumbnail / preview", "Thumbnail (IFD1)", "—", "xmp:Thumbnails", "—"],
    ["Edit history", "—", "—", "xmpMM:History", "Actions and ingredients (signed manifest)"],
  ],
};

function FieldTable() {
  const head = FIELD_TABLE.head ?? [];
  return (
    <div className="table-wrap" tabIndex={0}>
      <table>
        <caption className="sr-only">Typical fields of each metadata block</caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(FIELD_TABLE.rows ?? []).map((row, r) => {
            const cells = Array.isArray(row) ? row : row.cells ?? [];
            return (
              <tr key={r}>
                {cells.map((cell, c) =>
                  c === 0 ? (
                    <th key={c} scope="row">
                      {cell}
                    </th>
                  ) : (
                    <td key={c} data-label={head[c]}>
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Where to go next: the tool this page sends the visitor to, and the pages it
// sits beside. The links name their destination, as the site's link rule asks.
const RELATED: { href: string; label: string }[] = [
  { href: "/", label: "Metadata Editor: read, change and save the fields" },
  { href: "/fields/", label: "EXIF tags list: all 23 EXIF, IPTC and XMP fields" },
  { href: "/add-copyright-to-photos/", label: "Add copyright to photos: write rights and credit metadata" },
  { href: "/exif-viewer/", label: "exif data viewer" },
  { href: "/how-to-remove-metadata-from-photos/", label: "How to remove metadata from photos: the step-by-step guide" },
  { href: "/pricing/", label: "Pricing: what a paid plan adds for whole sets" },
  { href: "/contact/", label: "Contact: ask about a field or a format" },
];

function RelatedPages() {
  return (
    <section className="section" id="related-pages" aria-labelledby="related-pages-h">
      <div className="section-head">
        <h2 id="related-pages-h">Where to go next</h2>
      </div>
      <div className="section-body">
        <ul className="item-cards">
          {RELATED.map((link) => (
            <li key={link.href}>
              <h3>
                <a href={link.href}>{link.label}</a>
              </h3>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function MetadataStandardsPage({ config, content }: MetadataStandardsPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} currentPath="/metadata-standards/" />
      <main id="main">
        <article>
          <div className="container">
            <PageHero title={page.h1} lead={page.heroText} cta={primary} />
          </div>

          <div className="container page-prose">
            <Sections
              sections={sections}
              checkedLabel={t.lastChecked}
              after={{ "fields-by-block": <FieldTable />, "before-after": <BeforeAfterFigure /> }}
            />
            <Faq entries={page.faq} id="standards-faq" />
            <RelatedPages />
            {primary ? <BackToTool href={primary.href} label={primary.label} /> : null}
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
