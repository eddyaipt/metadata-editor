import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import type { PageRendererProps } from "./types.ts";
import { BackToTool, Faq, PageHero, Sections, pageBody } from "./page-parts.tsx";

// Same family as /metadata-standards/: header, one reading column, related
// pages, footer. The words stay the content file's; this page only lays them out.
const RELATED: { href: string; label: string }[] = [
  { href: "/", label: "Metadata Editor: read, change and save the fields" },
  { href: "/how-to-remove-metadata-from-photos/", label: "How to remove metadata from photos: the step-by-step guide" },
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

export default function HowToEditPhotoMetadataPage({ content, config }: PageRendererProps) {
  const body = pageBody(content);
  const primary = body.ctas?.find((cta) => cta.primary) ?? body.ctas?.[0];
  return (
    <>
      <SiteHeader config={config} currentPath="/how-to-edit-photo-metadata/" />
      <main id="main">
        <article>
          <div className="container">
            <PageHero title={body.h1} lead={body.heroText} cta={primary} />
          </div>
          <div className="container page-prose">
            <Sections sections={body.sections} />
            <Faq title="Editing questions" entries={body.faq} id="editing-faq" />
            <RelatedPages />
            {primary ? <BackToTool href={primary.href} label={primary.label} /> : null}
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
