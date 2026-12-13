import MetadataEditor from "../tool/MetadataEditor.tsx";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageRendererProps } from "./types.ts";
import { Faq, Inline, Sections, pageBody } from "./page-parts.tsx";

// The remover: the same editor as the home, opened with the removal preset
// (privacy, dates and source switches already on). The page's arc is the arc
// of sending a photo out: clean it, then the questions a sender asks, then
// back to the drop zone.
export default function RemoveMetadataPage({ content, config }: PageRendererProps) {
  const body = pageBody(content);
  const language = config.language || "en";
  const t = uiStringsFor(language);
  const closing = body.ctas?.find((cta) => cta.primary) ?? body.ctas?.[0];
  const secondary = body.ctas?.find((cta) => !cta.primary);
  return (
    <>
      <SiteHeader config={config} currentPath="/remove-metadata/" />
      <main id="main">
        <div className="container">
          <div className="first-screen">
            <h1 className="masthead">{body.h1}</h1>
            <p className="lede">
              <Inline text={body.heroText} />
            </p>

            <div id="editor">
              <MetadataEditor t={t} variant="remove" />
            </div>
          </div>

          <Sections sections={body.sections} checkedLabel={t.lastChecked} />
          <Faq
            title="Common questions about clearing metadata"
            body="The things visitors check before they send a file out."
            entries={body.faq}
            id="remove-faq"
          />

          {closing ? (
            <section className="section back-to-tool">
              <div className="section-body back-links">
                <a className="back-link" href="#editor">
                  {closing.label}
                </a>
                {secondary ? (
                  <a className="quiet-link" href={secondary.href}>
                    {secondary.label}
                  </a>
                ) : null}
                <a
                  className="quiet-link"
                  href="/how-to-remove-metadata-from-photos/"
                >
                  How to remove metadata from photos: the step-by-step guide
                </a>
                <a className="quiet-link" href="/exif-viewer/">exif data viewer</a>
              </div>
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
