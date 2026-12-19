"use client";

import { useState } from "react";
import MetadataEditor from "../tool/MetadataEditor.tsx";
import { ToolFrame } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageRendererProps } from "./types.ts";
import { Faq, Inline, Sections, pageBody } from "./page-parts.tsx";

// The remover: the same editor as the home, opened with the removal preset
// (privacy, dates and source fields pre-marked for removal on load).
export default function RemoveMetadataPage({ content, config }: PageRendererProps) {
  const body = pageBody(content);
  const language = config.language || "en";
  const t = uiStringsFor(language);
  const closing = body.ctas?.find((cta) => cta.primary) ?? body.ctas?.[0];
  const secondary = body.ctas?.find((cta) => !cta.primary);
  const [frameState, setFrameState] = useState("empty");
  const frameForKit =
    frameState === "working"
      ? "working"
      : frameState === "result"
        ? "result"
        : frameState === "error"
          ? "error"
          : "idle";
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
              <ToolFrame
                id="metadata-remover"
                label="Photo metadata remover"
                state={frameForKit}
                error={frameState === "error" ? "write" : undefined}
              >
                <MetadataEditor t={t} variant="remove" onFrameState={setFrameState} />
              </ToolFrame>
            </div>
          </div>

          <Sections
            sections={body.sections}
            checkedLabel={t.lastChecked}
            after={{
              tool: (
                <figure className="tool-aside" aria-label="Preset clearing summary">
                  <figcaption>Pre-selected in remover mode</figcaption>
                  <dl>
                    <div>
                      <dt>Privacy &amp; GPS</dt>
                      <dd>Marked for removal on load</dd>
                    </div>
                    <div>
                      <dt>Dates &amp; camera source</dt>
                      <dd>Marked for removal on load</dd>
                    </div>
                    <div>
                      <dt>Copyright &amp; caption</dt>
                      <dd>Kept unless you clear them</dd>
                    </div>
                  </dl>
                </figure>
              ),
            }}
          />
          <Faq
            title="Common questions about clearing metadata"
            body="The things visitors check before they send a file out."
            entries={body.faq}
            id="faq"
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
                <a className="quiet-link" href="/exif-viewer/">exif data viewer</a>
                <a className="quiet-link" href="/remove-gps-from-photos/">remove GPS data only</a>
                <a className="quiet-link" href="/add-copyright-to-photos/">add copyright while stripping</a>
                <a className="quiet-link" href="/fields/">EXIF tags list</a>
              </div>
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
