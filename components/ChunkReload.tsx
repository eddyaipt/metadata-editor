"use client";
// Stale-chunk resilience: after a deploy, an already-open page can reference
// hashed chunks that no longer exist. When a script or stylesheet from
// /_next/static/ fails, or a ChunkLoadError is thrown, reload once per
// navigation (guarded by sessionStorage so it never loops). Written as a
// client component because a <script> element is not admitted in authored JSX.
import { useEffect } from "react";

export function ChunkReload() {
  useEffect(() => {
    const key = "shipsite-chunk-reload:" + location.pathname;
    const once = () => {
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch { return; }
      location.reload();
    };
    const onError = (e: Event) => {
      const t = e.target;
      if (!t || !(t instanceof HTMLElement) || (t.tagName !== "SCRIPT" && t.tagName !== "LINK")) return;
      const src = (t as HTMLScriptElement).src || (t as HTMLLinkElement).href || "";
      if (String(src).indexOf("/_next/static/") >= 0) once();
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      if (r && (r.name === "ChunkLoadError" || /ChunkLoadError|Loading chunk .+ failed/.test(String((r && r.message) || r)))) once();
    };
    addEventListener("error", onError, true);
    addEventListener("unhandledrejection", onRejection);
    // No error within a few seconds of this navigation: the page's chunks all
    // loaded, so the guard may be cleared for a later deploy.
    const clear = setTimeout(() => { try { sessionStorage.removeItem(key); } catch { /* ignore */ } }, 8000);
    return () => {
      clearTimeout(clear);
      removeEventListener("error", onError, true);
      removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
