import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { BackToTool, Faq, PageHero, Sections, pageBody } from "./page-parts.tsx";

// The location-only guide: how to see and clear GPS fields while the rest of
// the metadata stays. The words are content/remove-gps-from-photos.json, in
// their order; nothing is reworded. Family: the same header, footer, type and
// section parts as /metadata-standards/ and /how-to-edit-photo-metadata/.

type RemoveGpsFromPhotosPageProps = { config: SiteConfig; content?: unknown };

// Where to go next: the tool the guide sends the visitor to, and the pages it
// sits beside — the wider removal tool and the editing guide.
const RELATED: { href: string; label: string }[] = [
  { href: "/remove-metadata/", label: "Remove metadata from a photo: the tool" },
  { href: "/exif-viewer/", label: "EXIF viewer: inspect GPS coordinates before sharing" },
  { href: "/how-to-edit-photo-metadata/", label: "How to edit photo metadata: the guide" },
  { href: "/add-copyright-to-photos/", label: "Add copyright to photos while clearing location" },
  { href: "/fields/", label: "EXIF tags list: all GPS, camera and rights tags" },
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

export default function RemoveGpsFromPhotosPage({ config, content }: RemoveGpsFromPhotosPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} currentPath="/remove-gps-from-photos/" />
      <main id="main">
        <article>
          <div className="container">
            <PageHero title={page.h1} lead={page.heroText} cta={primary} />
          </div>

          <div className="container page-prose">
            <Sections sections={sections} checkedLabel={t.lastChecked} />
            <Faq entries={page.faq} id="remove-gps-faq" />
            <RelatedPages />
            {primary ? <BackToTool href={primary.href} label={primary.label} /> : null}
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
