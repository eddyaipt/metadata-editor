"use client";

// The owner's analytics tags (owner-accounts.md, Analytics). One component of the
// site's document, rendered on the production build only: a preview worker must
// never report into the owner's live properties.
//
// Every id and address comes from lib/site-config.json -> analyticsTags, which
// Shipsite keeps current from the owner's settings, so a later id change needs
// no code change. A tag is loaded only when its key is there.
//
//   ga4         Google Analytics 4         gtag/js?id=<ga4>
//   clarity     Microsoft Clarity          clarity/tag/<id>
//   gtm         Google Tag Manager         gtm.js?id=<gtm>
//   cloudflare  Cloudflare Web Analytics   beacon.min.js
//   plausible   Plausible                  analyticsTags.plausible.src
//
// The vendor bootstrap is ordinary code in the effect, never script text. This
// file names no address other than the vendors' own entry points.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type WindowWithTags = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

function addScript(src: string, attrs: Record<string, string> = {}): void {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as { analyticsTags?: Record<string, unknown> }).analyticsTags ?? {};
    const win = window as WindowWithTags;

    const ga4 = typeof tags.ga4 === "string" ? tags.ga4.trim() : "";
    const clarity = typeof tags.clarity === "string" ? tags.clarity.trim() : "";
    const gtm = typeof tags.gtm === "string" ? tags.gtm.trim() : "";
    const cloudflare = typeof tags.cloudflare === "string" ? tags.cloudflare.trim() : "";
    const plausible = (tags.plausible ?? null) as { src?: string; domain?: string } | null;

    if (ga4) {
      win.dataLayer = win.dataLayer || [];
      win.gtag = function gtag() {
        // gtag forwards each call's arguments object as one dataLayer entry.
        win.dataLayer!.push(arguments);
      };
      win.gtag("js", new Date());
      win.gtag("config", ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`);
    }

    if (clarity) {
      win.clarity =
        win.clarity ||
        function clarityTag() {
          (win.clarity!.q = win.clarity!.q || []).push(arguments);
        };
      addScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`);
    }

    if (gtm) {
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`);
    }

    if (cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        defer: "",
        "data-cf-beacon": JSON.stringify({ token: cloudflare }),
      });
    }

    if (plausible && typeof plausible.src === "string" && plausible.src) {
      const attrs: Record<string, string> = {};
      if (typeof plausible.domain === "string" && plausible.domain) attrs["data-domain"] = plausible.domain;
      addScript(plausible.src, attrs);
    }
  }, []);
  return null;
}
