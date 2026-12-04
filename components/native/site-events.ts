// The site's own funnel events (owner-accounts.md, Analytics): one request to the site's Worker for each step
// of the visitor's path, so the owner can read how many visitors opened a page, started the job and finished it.
// Events carry short scalars only, never a photo and never anything that identifies a visitor by name.
//
//   page_view   once per page load
//   task_start  the visitor gave the tool its first input
//   task_complete the tool handed back a result
//   tool_job    once per job, after the visitor's first action on a fine or failed result

type Props = Record<string, string | number | boolean | null | undefined>;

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

export function trackEvent(name: string, props: Props = {}): void {
  if (typeof window === "undefined") return;
  const body = JSON.stringify({ name, path: window.location.pathname, props: clean(props) });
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
