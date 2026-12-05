"use client";

import { useEffect } from "react";
import { siteConfig } from "../../lib/site-config";

const analyticsTags = siteConfig.analyticsTags ?? {};

// The owner's analytics tags, rendered the way the owner's accounts rules ask:
// loaded on the production site only, never on a preview. Authored JSX may not
// carry a <script> tag, so the tags are appended from a client effect — the
// same element a visitor's browser would otherwise get from the <head>.
// Analytics ids are public identifiers (owner-accounts.md), never secrets.
const isProduction = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

function addScript(src: string, attrs: Record<string, string>) {
  const script = document.createElement("script");
  script.defer = true;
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
      if (analyticsTags.plausible?.src) {
        addScript(analyticsTags.plausible.src, {
          "data-domain": analyticsTags.plausible.domain ?? "",
        });
      }
      if (analyticsTags.cloudflare?.token) {
        addScript("https://static.cloudflareinsights.com/beacon.min.js", {
          "data-cf-beacon": JSON.stringify({ token: analyticsTags.cloudflare.token }),
        });
      }
    } catch {
      // Analytics must never break the page.
    }
  }, []);
  return null;
}
