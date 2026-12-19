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

// The editing guide: which fields to change, three steps, a real before/after
// comparison, and the editor itself at the end. The words are
// content/how-to-edit-photo-metadata.json, in its order; nothing is reworded.
// Family: same header, footer, type and section parts as /how-to-remove-metadata-from-photos/.

type HowToEditPhotoMetadataPageProps = { config: SiteConfig; content?: unknown };

const RELATED: { href: string; label: string }[] = [
  { href: "/", label: "Metadata Editor: read, change and save the fields" },
  { href: "/add-copyright-to-photos/", label: "Add copyright to photos: creator, notice and licence terms" },
  { href: "/fields/", label: "EXIF tags list: all 23 privacy, rights and provenance fields" },
  { href: "/how-to-remove-metadata-from-photos/", label: "How to remove metadata from photos: the step-by-step guide" },
  { href: "/remove-metadata/", label: "Remove metadata from a photo: the tool" },
  { href: "/exif-viewer/", label: "EXIF viewer: read a photo's metadata first" },
  { href: "/metadata-standards/", label: "EXIF vs IPTC vs XMP, and C2PA" },
  { href: "/remove-gps-from-photos/", label: "How to remove GPS data from photos: location only" },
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
        label="Edit photo metadata"
        state={frameForKit}
        error={frameState === "error" ? frameReason || "read_failed" : undefined}
      >
        <MetadataEditor t={t} onFrameState={onFrameState} />
      </ToolFrame>
      {stopped ? (
        <div className="paywall" data-shipsite-paywall="files_per_batch">
          <p>
            The free plan takes {free ? free.batch : 1} photo in one batch, and one photo is free with no account.
            A larger batch is a paid plan.
          </p>
          <ul className="plan-adds">
            {paid.map((item) => (
              <li key={item.id}>
                <p className="field-hint">{item.batch} photos in one batch — {priceLabel(item)}</p>
                <PlanCheckoutButton
                  href={`/api/pay/checkout?plan=${item.id}`}
                  label={`Get ${item.name} — ${priceLabel(item)}`}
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
  // The editor itself is the "after" of the last section: the guide ends on
  // the tool it teaches, exactly where its visitor lands.
  const toolAt = sections.findIndex((section) => section.id === "edit-in-editor");
  const before = toolAt >= 0 ? sections.slice(0, toolAt) : sections;
  const after = toolAt >= 0 ? sections.slice(toolAt) : [];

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
            <Faq title="Frequently asked questions" entries={page.faq} id="editing-faq" />
            <Sections sections={after} checkedLabel={t.lastChecked} after={{ "edit-in-editor": <GuideTool /> }} />
            <RelatedPages />
            {primary ? <BackToTool href={primary.href} label={primary.label} /> : null}
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
