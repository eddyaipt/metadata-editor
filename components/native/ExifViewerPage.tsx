"use client";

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
  // The kit reads ToolFrame's data-state as the viewer's step. "ready" means a
  // photo is parsed and its fields are on screen; the kit records that as the
  // result. A download of the original is the export. Nothing fires on load.
  const [frameState, setFrameState] = useState("empty");
  const [frameReason, setFrameReason] = useState("");
  const onFrameState = (next: string, reason?: string) => {
    setFrameState(next);
    if (reason) setFrameReason(reason);
  };
  // Pass the editor's state through. Mapping result onto success is fine only
  // after working has already been reported, which loadFiles does first.
  const frameForKit = frameState === "working" ? "working" : frameState === "success" || frameState === "result" ? "success" : frameState === "error" ? "error" : "idle";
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
              <ToolFrame id="exif-viewer" label="EXIF data viewer" state={frameForKit} error={frameState === "error" ? frameReason || "read_failed" : undefined}>
                <MetadataEditor t={t} variant="viewer" onFrameState={onFrameState} />
              </ToolFrame>
            </div>
          </div>

          <Sections
            sections={body.sections}
            checkedLabel={t.lastChecked}
            after={{
              tool: (
                <figure className="tool-aside" aria-label="Read-only EXIF viewer facts">
                  <figcaption>Read-only inspection</figcaption>
                  <dl>
                    <div>
                      <dt>Standards read</dt>
                      <dd>EXIF, IPTC and XMP</dd>
                    </div>
                    <div>
                      <dt>File modified</dt>
                      <dd>Never — read-only inspection</dd>
                    </div>
                    <div>
                      <dt>Upload</dt>
                      <dd>None — runs in your browser</dd>
                    </div>
                  </dl>
                </figure>
              ),
            }}
          />
          <Faq title="EXIF viewer questions" entries={body.faq} id="viewer-faq" />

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
                <a className="quiet-link" href="/fields/">
                  EXIF tags list (all 23 fields)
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
