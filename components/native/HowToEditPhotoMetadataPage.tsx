"use client";

import { useState } from "react";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { PLAN_TIERS } from "../../lib/plans.ts";
import PlanCheckoutButton from "./PlanCheckoutButton.tsx";
import MetadataEditor from "../tool/MetadataEditor.tsx";
import { ToolFrame } from "../Layout.tsx";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import {
  BackToTool,
  Faq,
  PageHero,
  Sections,
  pageBody,
} from "./page-parts.tsx";

// The editing guide: how to change EXIF dates, IPTC creator and copyright
// fields in a photo, with the site's own editor embedded in the page. The
// words are content/how-to-edit-photo-metadata.json, in its order; nothing
// is reworded. Family: same header, footer, type and section parts as the
// removal guide at /how-to-remove-metadata-from-photos/.

type HowToEditPhotoMetadataPageProps = { config: SiteConfig; content?: unknown };

// Where to go next: the tool pages this guide sits beside. The links name
// their destination, as the site's link rule asks.
const RELATED: { href: string; label: string }[] = [
  { href: "/remove-metadata/", label: "Remove photo metadata: the tool" },
  { href: "/how-to-remove-metadata-from-photos/", label: "How to remove metadata from photos, step by step" },
  { href: "/exif-viewer/", label: "EXIF viewer: read a photo's metadata first" },
  { href: "/metadata-standards/", label: "EXIF vs IPTC vs XMP, and C2PA" },
];

function RelatedPages() {
  return (
    <section className="section" id="next" aria-labelledby="related-pages-h">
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

function GuideTool() {
  const t = uiStringsFor("en");
  const [frameState, setFrameState] = useState("empty");
  const [frameReason, setFrameReason] = useState("");
  const [stopped, setStopped] = useState(false);
  const onFrameState = (next: string, reason?: string) => {
    setFrameState(next);
    if (reason) setFrameReason(reason);
    if (next === "paywall" && reason === "files_per_batch") setStopped(true);
  };
  const frameForKit =
    frameState === "working" ? "working" : frameState === "result" || frameState === "success" ? "success" : frameState === "error" ? "error" : "idle";
  const free = PLAN_TIERS.find((item) => item.id === "free");
  const paid = PLAN_TIERS.filter((item) => item.monthly > 0);
  return (
    <div id="editor" className="guide-tool">
      <ToolFrame
        id="edit-metadata-guide"
        label="Photo metadata editor"
        state={frameForKit}
        error={frameState === "error" ? frameReason || "read_failed" : undefined}
      >
        <MetadataEditor t={t} onFrameState={onFrameState} />
      </ToolFrame>
      {stopped ? (
        <div className="paywall" data-shipsite-paywall="files_per_batch">
          <p>
            The free plan takes {free ? free.batch : 1} file in one batch. A larger batch is a paid plan.
          </p>
          <ul className="plan-adds">
            {paid.map((item) => (
              <li key={item.id}>
                <p className="field-hint">Free is 1 file. Pro is 25 files. Studio is 200 files.</p>
                <PlanCheckoutButton
                  href={`/api/pay/checkout?plan=${item.id}`}
                  label={item.id === "pro" ? "Get Pro — $2.99/month" : item.id === "studio" ? "Get Studio — $6.99/month" : `Get ${item.name} — $${item.monthly.toFixed(2)}/month`}
                  product={item.id}
                />
              </li>
            ))}
          </ul>
          <p>
            <a href="/pricing/">See the plans</a>
          </p>
        </div>
      ) : null}
    </div>
  );
}

export default function HowToEditPhotoMetadataPage({ config, content }: HowToEditPhotoMetadataPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];
  const toolAt = sections.findIndex((section) => section.id === "tool");
  const before = toolAt >= 0 ? sections.slice(0, toolAt + 1) : sections;
  const after = toolAt >= 0 ? sections.slice(toolAt + 1) : [];

  return (
    <>
      <SiteHeader config={config} currentPath="/how-to-edit-photo-metadata/" />
      <main id="main">
        <article>
          <div className="container">
            <PageHero title={page.h1} lead={page.heroText} cta={primary} />
          </div>

          <div className="container page-prose">
            <Sections sections={before} checkedLabel={t.lastChecked} />
            <div id="tool" className="guide-anchor">
              <GuideTool />
            </div>
            {after.length ? <Sections sections={after} checkedLabel={t.lastChecked} /> : null}
            <Faq entries={page.faq} id="editing-faq" />
            <RelatedPages />
            {primary ? <BackToTool href={primary.href} label={primary.label} /> : null}
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
