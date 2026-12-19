"use client";

import { useState } from "react";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { PLAN_TIERS, priceLabel } from "../../lib/plans.ts";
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
  { href: "/remove-gps-from-photos/", label: "Remove GPS data from photos: location only" },
  { href: "/how-to-edit-photo-metadata/", label: "How to edit photo metadata" },
  { href: "/add-copyright-to-photos/", label: "Add copyright to photos: keep rights while clearing EXIF" },
  { href: "/exif-viewer/", label: "EXIF viewer: read a photo's metadata first" },
  { href: "/fields/", label: "EXIF tags list: every field the tool reads and clears" },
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
        id="remove-metadata-guide"
        label="Remove metadata from a photo"
        state={frameForKit}
        error={frameState === "error" ? frameReason || "read_failed" : undefined}
      >
        <MetadataEditor t={t} variant="remove" onFrameState={onFrameState} />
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

export default function HowToRemoveMetadataPage({ config, content }: HowToRemoveMetadataPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];
  const stripAt = sections.findIndex((section) => section.id === "steps");
  const before = stripAt >= 0 ? sections.slice(0, stripAt + 1) : sections;
  const after = stripAt >= 0 ? sections.slice(stripAt + 1) : [];

  return (
    <>
      <SiteHeader config={config} currentPath="/how-to-remove-metadata-from-photos/" />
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
