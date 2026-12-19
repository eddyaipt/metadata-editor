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

type AddCopyrightToPhotosPageProps = { config: SiteConfig; content?: unknown };

const RELATED: { href: string; label: string }[] = [
  { href: "/", label: "Metadata Editor: edit any photo metadata field" },
  { href: "/fields/", label: "EXIF, IPTC & XMP field list: every tag explained" },
  { href: "/how-to-edit-photo-metadata/", label: "How to edit photo metadata: step-by-step guide" },
  { href: "/metadata-standards/", label: "EXIF vs IPTC vs XMP, and C2PA" },
  { href: "/remove-metadata/", label: "Metadata remover: strip GPS while keeping copyright" },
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

function CopyrightEditorTool() {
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
        id="copyright-metadata-editor"
        label="Add copyright metadata to a photo"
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

export default function AddCopyrightToPhotosPage({ config, content }: AddCopyrightToPhotosPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} currentPath="/add-copyright-to-photos/" />
      <main id="main">
        <article>
          <div className="container">
            <PageHero title={page.h1} lead={page.heroText} cta={primary} />
          </div>
          <div className="container page-prose">
            <Sections
              sections={sections}
              checkedLabel={t.lastChecked}
              after={{ "add-copyright-editor": <CopyrightEditorTool /> }}
            />
            <Faq title="Copyright metadata questions" entries={page.faq} id="copyright-faq" />
            <RelatedPages />
            {primary ? <BackToTool href={primary.href} label={primary.label} /> : null}
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
