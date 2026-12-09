"use client";

import { useEffect, useState } from "react";

/**
 * The pricing page's real results figure. It fetches the Worker's
 * /api/stats/results, which sums the completed edit downloads the editor
 * itself pings into the D1 table over the past 7 days. The real number is
 * shown as it is — including an honest 0 — never an estimate or a target.
 */
export default function WeeklyResults() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/stats/results", { headers: { Accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { count?: number } | null) => {
        if (alive && data && Number.isFinite(Number(data.count))) {
          setCount(Number(data.count));
        }
      })
      .catch(() => {
        // A failed fetch simply leaves the line out; nothing is invented.
      });
    return () => {
      alive = false;
    };
  }, []);

  if (count === null) return null;
  return (
    <p className="weekly-results" data-shipsite-results-count={String(count)}>
      Real photo edits downloaded here in the last 7 days: <strong>{count}</strong>
    </p>
  );
}
