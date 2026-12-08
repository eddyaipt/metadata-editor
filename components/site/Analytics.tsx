"use client";

import { useEffect } from "react";
import { siteConfig } from "../../lib/site-config";

const analyticsTags = siteConfig.analyticsTags ?? {};

// The owner's analytics tags, rendered the way the owner's accounts rules ask:
// loaded on the production site only, never on a preview. Authored JSX may not
// carry a <script> tag, so the tags are appended from a client effect — the
// same element a visitor's browser would otherwise get from the <head>.
// Analytics ids are public identifiers (owner-accounts.md), never secrets.
// Each vendor's tag loads only when its key is present in analyticsTags
// (lib/site-config.json), so an id change needs no code change here.
const isProduction = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

function addScript(src: string, attrs: Record<string, string>) {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  for (const [key, value] of Object.entries(attrs)) {
    script.setAttribute(key, value);
  }
  document.head.appendChild(script);
}

export function Analytics() {
  useEffect(() => {
    if (!isProduction) return;
    try {
      // GA4: the gtag.js bootstrap, then the loader script.
      if (analyticsTags.ga4) {
        const w = window as unknown as {
          dataLayer?: unknown[];
          gtag?: (...args: unknown[]) => void;
        };
        w.dataLayer = w.dataLayer || [];
        w.gtag = function gtag() {
          // eslint-disable-next-line prefer-rest-params
          w.dataLayer!.push(arguments);
        };
        w.gtag("js", new Date());
        w.gtag("config", analyticsTags.ga4);
        addScript(`https://www.googletagmanager.com/gtag/js?id=${analyticsTags.ga4}`, {});
      }
      // Microsoft Clarity: the clarity stub, then the tag script.
      if (analyticsTags.clarity) {
        const w = window as unknown as {
          clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
        };
        w.clarity =
          w.clarity ||
          function clarity(...args: unknown[]) {
            (w.clarity!.q = w.clarity!.q || []).push(args);
          };
        addScript(`https://www.clarity.ms/tag/${analyticsTags.clarity}`, {});
      }
      // Google Tag Manager: the dataLayer gtm.start event, then the loader.
      if (analyticsTags.gtm) {
        const w = window as unknown as { dataLayer?: unknown[] };
        w.dataLayer = w.dataLayer || [];
        w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
        addScript(`https://www.googletagmanager.com/gtm.js?id=${analyticsTags.gtm}`, {});
      }
      // Cloudflare Web Analytics: the beacon with its token attribute. The
      // config may hold the token as a plain string or as { token }.
      const cloudflareToken =
        typeof analyticsTags.cloudflare === "string"
          ? analyticsTags.cloudflare
          : analyticsTags.cloudflare?.token;
      if (cloudflareToken) {
        addScript("https://static.cloudflareinsights.com/beacon.min.js", {
          "data-cf-beacon": JSON.stringify({ token: cloudflareToken }),
        });
      }
      // Plausible: the owner-configured script with its site domain.
      if (analyticsTags.plausible?.src) {
        addScript(analyticsTags.plausible.src, {
          "data-domain": analyticsTags.plausible.domain ?? "",
        });
      }
    } catch {
      // Analytics must never break the page.
    }
  }, []);
  return null;
}
