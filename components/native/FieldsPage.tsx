import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import {
  FIELDS,
  READ_ONLY_FORMATS,
  WRITABLE_FORMATS,
  type FieldDef,
  type FieldGroupId,
} from "../../lib/metadata/fields";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { BackToTool, Faq, PageHero, Sections, pageBody } from "./page-parts.tsx";

type FieldsPageProps = { config: SiteConfig; content?: unknown };

const RELATED: { href: string; label: string }[] = [
  { href: "/", label: "Metadata Editor: edit or strip any field" },
  { href: "/exif-viewer/", label: "EXIF viewer: inspect all fields read-only" },
  { href: "/remove-metadata/", label: "Metadata remover: strip privacy fields" },
  { href: "/add-copyright-to-photos/", label: "Add copyright to photos: rights guide" },
  { href: "/metadata-standards/", label: "EXIF vs IPTC vs XMP, and C2PA" },
  { href: "/remove-gps-from-photos/", label: "Remove GPS data from photos" },
];

function formatStandards(field: FieldDef): string {
  const standards: string[] = [];
  if (field.exif) standards.push(`EXIF (${field.exif.block.toUpperCase()})`);
  if (typeof field.iptc === "number") standards.push(`IPTC 2:${field.iptc}`);
  if (field.xmp) standards.push(`XMP ${field.xmp}`);
  return standards.join(" · ") || "—";
}

function GroupFieldTable({ group, caption }: { group: FieldGroupId; caption: string }) {
  const rows = FIELDS.filter((field) => field.group === group);
  return (
    <div className="table-wrap" tabIndex={0}>
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Field</th>
            <th scope="col">Tag specification</th>
            <th scope="col">Written across</th>
            <th scope="col">Default remover state</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((field) => (
            <tr key={field.key}>
              <th scope="row">{field.label}</th>
              <td data-label="Tag specification">
                <code className="tag-code">{field.tag}</code>
              </td>
              <td data-label="Written across">{formatStandards(field)}</td>
              <td data-label="Default remover state">
                {field.sweep ? "Pre-marked to strip" : "Kept unless selected"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FormatSupportTable() {
  return (
    <div className="table-wrap" tabIndex={0}>
      <table>
        <caption className="sr-only">Format read and write support</caption>
        <thead>
          <tr>
            <th scope="col">Format</th>
            <th scope="col">Capabilities</th>
            <th scope="col">Notes</th>
          </tr>
        </thead>
        <tbody>
          {WRITABLE_FORMATS.map((fmt) => (
            <tr key={fmt}>
              <th scope="row">{fmt}</th>
              <td data-label="Capabilities">Read &amp; write in browser</td>
              <td data-label="Notes">Rewrites EXIF, IPTC and XMP metadata without recompressing pixels.</td>
            </tr>
          ))}
          {READ_ONLY_FORMATS.map((fmt) => (
            <tr key={fmt.label}>
              <th scope="row">{fmt.label}</th>
              <td data-label="Capabilities">Read-only inspection</td>
              <td data-label="Notes">{fmt.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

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

export default function FieldsPage({ config, content }: FieldsPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} currentPath="/fields/" />
      <main id="main">
        <article>
          <div className="container">
            <PageHero title={page.h1} lead={page.heroText} cta={primary} />
          </div>
          <div className="container page-prose">
            <Sections
              sections={sections}
              checkedLabel={t.lastChecked}
              after={{
                "privacy-fields": <GroupFieldTable group="privacy" caption="Privacy metadata tags" />,
                "rights-fields": <GroupFieldTable group="rights" caption="Rights and copyright metadata tags" />,
                "source-fields": <GroupFieldTable group="source" caption="Provenance metadata tags" />,
                "supported-formats": <FormatSupportTable />,
              }}
            />
            <Faq title="Metadata field questions" entries={page.faq} id="fields-faq" />
            <RelatedPages />
            {primary ? <BackToTool href={primary.href} label={primary.label} /> : null}
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
