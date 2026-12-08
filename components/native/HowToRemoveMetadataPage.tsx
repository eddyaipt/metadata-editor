import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import {
  BackToTool,
  Faq,
  PageHero,
  Sections,
  pageBody,
} from "./page-parts.tsx";

// The step-by-step guide: how to strip EXIF, GPS and XMP from a photo, with
// the site's own before/after readback as proof. The words are
// content/how-to-remove-metadata-from-photos.json, in its order; nothing is
// reworded. Family: same header, footer, type and section parts as
// /metadata-standards/.

type HowToRemoveMetadataPageProps = { config: SiteConfig; content?: unknown };

// Where to go next: the tool pages this guide sits beside. The links name
// their destination, as the site's link rule asks.
const RELATED: { href: string; label: string }[] = [
  { href: "/remove-metadata/", label: "Remove metadata from a photo: the tool" },
  { href: "/exif-viewer/", label: "EXIF viewer: read a photo's metadata first" },
  { href: "/metadata-standards/", label: "EXIF vs IPTC vs XMP, and C2PA" },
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

export default function HowToRemoveMetadataPage({ config, content }: HowToRemoveMetadataPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} currentPath="/how-to-remove-metadata-from-photos/" />
      <main id="main">
        <article>
          <div className="container">
            <PageHero title={page.h1} lead={page.heroText} cta={primary} />
          </div>

          <div className="container page-prose">
            <Sections sections={sections} checkedLabel={t.lastChecked} />
            <Faq entries={page.faq} id="guide-faq" />
            <RelatedPages />
            {primary ? <BackToTool href={primary.href} label={primary.label} /> : null}
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
