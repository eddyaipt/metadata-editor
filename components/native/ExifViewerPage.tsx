import { useState } from "react";
import MetadataEditor from "../tool/MetadataEditor.tsx";
import { ToolFrame } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageRendererProps } from "./types.ts";
import { Faq, Inline, Sections, pageBody } from "./page-parts.tsx";

// The viewer: the same editor as the home, opened read-only. Every field is
// listed with its value and nothing is editable — that is what the viewer
// preset renders. The arc is evidential: read the record, then what EXIF
// holds, then the questions, then back to the reading surface.
export default function ExifViewerPage({ content, config }: PageRendererProps) {
  const body = pageBody(content);
  const language = config.language || "en";
  const t = uiStringsFor(language);
  const closing = body.ctas?.find((cta) => cta.primary) ?? body.ctas?.[0];
  const secondary = body.ctas?.find((cta) => !cta.primary);
  return (
    <>
      <SiteHeader config={config} currentPath="/exif-viewer/" />
      <main id="main">
        <div className="container">
          <div className="first-screen">
            <h1 className="masthead">{body.h1}</h1>
            <p className="lede">
              <Inline text={body.heroText} />
            </p>

            <div id="editor">
              <MetadataEditor t={t} variant="viewer" />
            </div>
          </div>

          <Sections sections={body.sections} checkedLabel={t.lastChecked} />
          <Faq title="EXIF viewer questions" entries={body.faq} id="viewer-faq" />

          {closing ? (
            <section className="section back-to-tool">
              <div className="section-body back-links">
                <a className="btn btn--primary" href="#editor">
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
              </div>
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
