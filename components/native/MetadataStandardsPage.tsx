import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { FileMap } from "./home-figures";
import { Faq, PageHero, Paragraphs, Sections, pageBody } from "./page-parts";

// The standards explainer: which of EXIF, IPTC and XMP holds what, read
// against the editor's own field map so the page shows the same fields the
// tool edits. Sections carry the words, the figures carry the structure.
type StandardsPageProps = { config: SiteConfig; content?: unknown };

export default function MetadataStandardsPage({ config, content }: StandardsPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];
  const fieldMap = sections.find((s) => s.id === "field-map");

  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container">
          <PageHero title={page.h1} lead={page.heroText} cta={primary} />
        </div>
        <div className="container page-prose">
          <Sections
            sections={sections.filter((s) => s.id !== "field-map")}
            checkedLabel={t.lastChecked}
          />
          {fieldMap ? (
            <section className="section" id={fieldMap.id}>
              <div className="section-head">
                {fieldMap.title ? <h2>{fieldMap.title}</h2> : null}
              </div>
              <div className="section-body">
                <Paragraphs text={fieldMap.body} />
                <FileMap language="en" />
              </div>
            </section>
          ) : null}
          <Faq entries={page.faq} />
          <section className="section back-to-tool">
            <div className="section-body">
              <a className="btn btn--primary" href="/#editor">
                {t.openEditor}
              </a>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
