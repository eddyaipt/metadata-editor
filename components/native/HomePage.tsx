"use client";

import { useState } from "react";
import MetadataEditor from "../tool/MetadataEditor.tsx";
import { ToolFrame } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { uiStringsFor } from "../../lib/ui-strings";
import { PLAN_TIERS } from "../../lib/plans";
import type { PageRendererProps } from "./types.ts";
import { Faq, Inline, Sections, pageBody } from "./page-parts.tsx";
import ContactForm from "../tool/ContactForm.tsx";

// The home: the headline and one sentence set as a masthead, the editor itself
// as the first screen's subject, then the questions a photographer asks while
// looking at the result of it. The sections render in the order
// content/home.json gives them.
export default function HomePage({ content, config }: PageRendererProps) {
  const body = pageBody(content);
  const language = config.language || "en";
  const t = uiStringsFor(language);
  const closing = body.ctas?.find((cta) => cta.primary) ?? body.ctas?.[0];
  const [frameState, setFrameState] = useState("empty");
  // The kit reads ToolFrame's data-state as the tool's step. "ready" means a photo
  // is open, not a finished result: only working, result and error are steps.
  const frameForKit = frameState === "working" ? "working" : frameState === "result" ? "result" : frameState === "error" ? "error" : "idle";
  const priced = PLAN_TIERS.filter((tier) => tier.monthly > 0);
  const backAside = (
    <figure className="tool-aside" aria-label="Free, and where paying starts">
      <figcaption>Free, and where paying starts</figcaption>
      <dl>
        <div>
          <dt>One photo in a run</dt>
          <dd>Free</dd>
        </div>
        <div>
          <dt>A second file in the same run</dt>
          <dd>The plans open</dd>
        </div>
      </dl>
    </figure>
  );
  return (
    <>
      <SiteHeader config={config} currentPath="/" />
      <main id="main">
        <div className="container">
          <div className="first-screen">
            <h1 className="masthead">{body.h1}</h1>
            <p className="lede">{body.heroText}</p>

            <div id="editor">
              <ToolFrame id="photo-editor" label="Photo metadata editor" state={frameForKit} error={frameState === "error" ? "write" : undefined}>
                <MetadataEditor t={t} onFrameState={setFrameState} />
              </ToolFrame>
            </div>
          </div>

          {/* An aside beside the tool's steps: the job in numbers, so the
              two-column section never leaves an empty half. "back-to-the-editor"
              renders after the FAQ (the growth record's order), so it is held
              back here. */}
          <Sections
            sections={(body.sections ?? []).filter((s) => s.id !== "back-to-the-editor")}
            checkedLabel={t.lastChecked}
            after={{
              "what-metadata-editor-does": (
                <figure className="tool-aside" aria-label="The whole job, one screen">
                  <figcaption>The whole job, one screen</figcaption>
                  <dl>
                    <div>
                      <dt>Read</dt>
                      <dd>EXIF, IPTC and XMP, in your browser</dd>
                    </div>
                    <div>
                      <dt>Edit or clear</dt>
                      <dd>Any field, before and after shown</dd>
                    </div>
                    <div>
                      <dt>Save</dt>
                      <dd>Download the photo; nothing is uploaded</dd>
                    </div>
                  </dl>
                </figure>
              ),
              "free-then-paid": (
                <figure className="tool-aside" aria-label="What the plans cost">
                  <figcaption>What the plans cost today</figcaption>
                  <p className="plan-prices" data-plan-prices>
                    {priced.map((tier) => (
                      <span key={tier.id}>
                        {tier.name} ${tier.monthly.toFixed(2)}/month, {tier.batch} photos a batch.{" "}
                      </span>
                    ))}
                    <a href="/pricing/">Open the plans</a>
                  </p>
                </figure>
              ),
              tool: (
                <figure className="tool-aside" aria-label="The job in numbers">
                  <figcaption>The job in numbers</figcaption>
                  <dl>
                    <div>
                      <dt>Field groups</dt>
                      <dd>3</dd>
                    </div>
                    <div>
                      <dt>Formats read &amp; written</dt>
                      <dd>4</dd>
                    </div>
                    <div>
                      <dt>Nothing is uploaded</dt>
                      <dd>Yes</dd>
                    </div>
                  </dl>
                  <p>Every edit is checked by reading the metadata back from the downloaded file.</p>
                </figure>
              ),
              "sample-before-after": (
                <figure className="tool-aside" aria-label="The sample file, before and after">
                  <figcaption>The sample file, before and after</figcaption>
                  <dl>
                    <div>
                      <dt>Before</dt>
                      <dd>Read it field by field in the editor</dd>
                    </div>
                    <div>
                      <dt>After</dt>
                      <dd>Only the fields you kept</dd>
                    </div>
                    <div>
                      <dt>After download</dt>
                      <dd>The file is read back and compared</dd>
                    </div>
                  </dl>
                </figure>
              ),
              "edit-or-clear": (
                <figure className="tool-aside" aria-label="Edit or clear, decided per field">
                  <figcaption>Two decisions, one screen</figcaption>
                  <dl>
                    <div>
                      <dt>Edit</dt>
                      <dd>The field stays, corrected</dd>
                    </div>
                    <div>
                      <dt>Clear</dt>
                      <dd>The field goes before it travels</dd>
                    </div>
                  </dl>
                </figure>
              ),
              "about-this-tool": (
                <figure className="tool-aside" aria-label="Where this editor gets used">
                  <figcaption>Where it gets used</figcaption>
                  <dl>
                    <div>
                      <dt>Client deliveries</dt>
                      <dd>Freelance photographers</dd>
                    </div>
                    <div>
                      <dt>Stock submissions</dt>
                      <dd>Fields cleared first</dd>
                    </div>
                    <div>
                      <dt>Marketplace listings</dt>
                      <dd>No home coordinates shown</dd>
                    </div>
                  </dl>
                </figure>
              ),
              "back-to-the-editor": backAside,
              "get-started": (
                <figure className="tool-aside" aria-label="The one-photo loop">
                  <figcaption>The one-photo loop</figcaption>
                  <dl>
                    <div>
                      <dt>1 · Drop a photo</dt>
                      <dd>Fields group as it reads</dd>
                    </div>
                    <div>
                      <dt>2 · Edit or clear</dt>
                      <dd>Before and after beside each field</dd>
                    </div>
                    <div>
                      <dt>3 · Download</dt>
                      <dd>The read-back verifies it</dd>
                    </div>
                  </dl>
                </figure>
              ),
            }}
          />

          <section className="section contact-section" id="contact-message">
            <div className="section-body">
              <h2>{t.contactMessageLabel}</h2>
              <ContactForm t={t} />
            </div>
          </section>

          <Faq title="Questions people ask" entries={body.faq} id="faq" />

          {/* The growth record's last section: after the FAQ, hand the visitor
              back to the editor with one clear way in. */}
          <Sections
            sections={(body.sections ?? []).filter((s) => s.id === "back-to-the-editor")}
            after={{ "back-to-the-editor": backAside }}
          />

          {closing ? (
            <section className="section back-to-tool">
              <div className="section-body">
                <a className="back-link" href="#editor">
                  {closing.label}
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
