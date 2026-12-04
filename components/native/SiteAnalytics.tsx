"use client";

// Page entrance: on the first page view of a browser tab (or when the visitor arrived from
// another host) the site sends page_view with entrance: true, so the owner's data view counts
// entrances apart from in-site navigation.
import { useEffect } from "react";
import { trackEvent } from "./site-events";

export function SiteAnalytics() {
  useEffect(() => {
    let entrance = true;
    try {
      if (sessionStorage.getItem("ss_pv")) entrance = false;
      else sessionStorage.setItem("ss_pv", "1");
    } catch {
      /* storage blocked: treat as entrance */
    }
    try {
      const ref = document.referrer;
      if (ref && new URL(ref).host !== window.location.host) entrance = true;
    } catch {
      /* no referrer */
    }
    trackEvent("page_view", { entrance });
  }, []);
  return null;
}
