"use client";

import { useEffect, useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { toolStrings } from "../../lib/tool-strings";
import { type PlanTier } from "../../lib/plans";

type PayMode = "none" | "test" | "live";

/**
 * Whether the site's own Worker has payment keys bound, read from
 * /api/pay/status. Test mode (the Waffo test merchant) offers a real hosted
 * checkout that charges nothing; live charges. With no keys bound at all no
 * card offers a buy button.
 */
function usePayMode(): PayMode {
  // The buy buttons are rendered on the server (the Worker's status route is
  // the only gate); this fetch only corrects them when the keys have been
  // removed since the build.
  const [mode, setMode] = useState<PayMode>("test");
  useEffect(() => {
    let alive = true;
    fetch("/api/pay/status", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((status: { keysBound?: boolean; mode?: string }) => {
        if (!alive) return;
        setMode(status && status.keysBound && status.mode === "live" ? "live" : status && status.keysBound ? "test" : "none");
      })
      .catch(() => {
        // leave the server-rendered state
      });
    return () => {
      alive = false;
    };
  }, []);
  return mode;
}

const whole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const cents = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function money(value: number): string {
  return Number.isInteger(value) ? whole.format(value) : cents.format(value);
}

/**
 * The three plan cards. Every figure comes from lib/plans.ts, which is the
 * pricing data. Each card shows its monthly price ($2.99 Pro, $6.99 Studio —
 * monthly billing only, no yearly tier); the buy button goes straight to the
 * hosted checkout for that tier (/api/pay/checkout?plan=<tier id>); a visitor
 * who is not signed in is redirected through Google sign-in first by the
 * Worker. Test mode (the Waffo test merchant) charges nothing.
 */
export default function PricingCards({
  tiers,
  t,
}: {
  tiers: PlanTier[];
  t: UiStrings;
}) {
  const payMode = usePayMode();
  return (
    <div className="price-block">
      <div className="plans">
        {tiers.map((tier) => {
          const free = tier.monthly === 0;
          const checkoutOpen = payMode === "live" || payMode === "test";
          return (
            <article key={tier.id} className={`plan plan--${tier.id}`}>
              <div className="plan-head">
                <h2 className="plan-name">{tier.name}</h2>
                {tier.id === "pro" ? (
                  <span className="plan-badge">{toolStrings.planRecommended}</span>
                ) : null}
              </div>
              <p className="plan-price">
                <span className="plan-figure">{money(tier.monthly)}</span>
                <span className="plan-per">{free ? t.planFreeUnit : t.planPerMonth}</span>
              </p>
              {!free && checkoutOpen ? (
                <a
                  className="btn btn--primary plan-cta"
                  href={`/api/pay/checkout?plan=${tier.id}`}
                  data-shipsite-checkout="true"
                  data-product={tier.id}
                >
                  {formatMessage(toolStrings.planBuyCta, { plan: tier.name, price: money(tier.monthly) })}
                </a>
              ) : null}
              {!free && payMode === "none" ? <p className="plan-soon-note">Checkout opens soon.</p> : null}
            </article>
          );
        })}
      </div>
      {payMode === "test" ? (
        <p className="plan-test-note">Test checkout — no real charge yet.</p>
      ) : null}
    </div>
  );
}
