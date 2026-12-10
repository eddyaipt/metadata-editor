// The site's own funnel events (owner-accounts.md, Analytics): one request to the site's Worker for each step
// of the visitor's path, so the owner can read how many visitors opened a page, started the job and finished it.
// Events carry short scalars only, never a photo and never anything that identifies a visitor by name.
//
//   page_view   once per page load
//   task_start  the visitor gave the tool its first input
//   task_complete the tool handed back a result
//   tool_job    once per job, after the visitor's first action on a fine or failed result

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
  }
}

// One page_view per page load; the first on a fresh session carries entrance=true so the
// owner can tell a visitor who arrived from outside from one moving between pages.
export function trackPageView(): void {
  if (typeof window === "undefined") return;
  let entrance = true;
  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    const fromSameSite =
      document.referrer !== "" && new URL(document.referrer).host === window.location.host;
    if (fromSameSite || nav?.type === "reload") entrance = false;
  } catch {
    /* count the visit as an arrival */
  }
  trackEvent("page_view", { entrance });
}

type Props = Record<string, string | number | boolean | null | undefined>;

const SID_KEY = "shipsite-sid";
const SID_AT = "shipsite-sid-at";
const SID_IDLE_MS = 30 * 60 * 1000;

/** The visit's id: 16 random lowercase hex characters, kept in sessionStorage
 * with the time of the tab's last event, made anew in a new tab or after 30
 * minutes without an event. Never a cookie, never in localStorage. */
function visitId(): string {
  let id = "";
  try {
    const stored = window.sessionStorage.getItem(SID_KEY) || "";
    const at = Number(window.sessionStorage.getItem(SID_AT) || "0");
    const fresh = /^[a-f0-9]{16}$/.test(stored) && Date.now() - at < SID_IDLE_MS;
    id = fresh
      ? stored
      : Array.from(crypto.getRandomValues(new Uint8Array(8)))
          .map((byte) => byte.toString(16).padStart(2, "0"))
          .join("");
    window.sessionStorage.setItem(SID_KEY, id);
    window.sessionStorage.setItem(SID_AT, String(Date.now()));
  } catch {
    id = "";
  }
  return id;
}

function clean(props: Props): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) continue;
    if (typeof value === "string") out[key] = value.slice(0, 120);
    else if (typeof value === "number") out[key] = Number.isFinite(value) ? value : 0;
    else if (typeof value === "boolean") out[key] = value;
  }
  return out;
}

/** The visitor downloaded or copied the finished file. Called from the download
 * and copy controls, never from page load. */
export function trackExport(kind: string): void {
  trackEvent("export", { kind });
}

export function trackEvent(name: string, props: Props = {}): void {
  if (typeof window === "undefined") return;
  const body = JSON.stringify({
    name,
    path: window.location.pathname,
    props: clean(props),
    sid: visitId(),
  });
  // Clarity tagging (owner-accounts.md, Analytics): name every recorded event so the owner can
  // open Clarity's recordings of one funnel step from Studio's data view.
  window.clarity?.("event", name);
  window.clarity?.("set", "funnel_step", name);
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/_site/events", blob)) return;
    }
  } catch {
    /* fall through to fetch */
  }
  void fetch("/api/_site/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}
