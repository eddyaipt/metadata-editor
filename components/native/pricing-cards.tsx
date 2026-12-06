"use client";

import { useEffect, useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { toolStrings } from "../../lib/tool-strings";
import { type PlanTier } from "../../lib/plans";

type PayMode = "unknown" | "test" | "live";

/**
 * Which mode checkout is in, read from the Worker. Buying waits for the
 * owner's live payment keys: while checkout runs in test mode (or the status
 * route has not answered yet) no plan card offers a buy button — a visitor
 * cannot be sent to a charge — and the card says the checkout opens here
 * once payments go live.
 */
function usePayMode(): PayMode {
  const [mode, setMode] = useState<PayMode>("unknown");
  useEffect(() => {
    let alive = true;
    fetch("/api/pay/status", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((status: { mode?: string }) => {
        if (alive) setMode(status && status.mode === "live" ? "live" : "test");
      })
      .catch(() => {
        if (alive) setMode("test");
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
 * pricing contract's own data. Each card shows the monthly price with the
 * yearly price beside it ("or $70 a year, billed yearly"): the buy button goes
 * straight to the hosted checkout for that tier
 * (/api/pay/checkout?plan=<tier id>); a visitor who is not signed in is
 * redirected through Google sign-in first by the Worker.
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
          const checkoutLive = payMode === "live";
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
              {!free && tier.yearly > 0 ? (
                <p className="plan-yearly">
                  or {money(tier.yearly)} a year, billed yearly
                </p>
              ) : null}
              <ul className="plan-adds">
                {tier.adds.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {free ? (
                <a className="btn btn--primary plan-cta" href="/#editor">
                  {t.openEditor}
                </a>
              ) : checkoutLive ? (
                <a
                  className="btn btn--primary plan-cta"
                  href={`/api/pay/checkout?plan=${tier.id}`}
                  data-shipsite-checkout="true"
                  data-product={tier.id}
                >
                  {formatMessage(toolStrings.planBuyCta, { plan: tier.name, price: money(tier.monthly) })}
                </a>
              ) : (
                <p className="plan-soon-note">
                  {tier.id === "pro"
                    ? toolStrings.planCheckoutSoonPro
                    : toolStrings.planCheckoutSoonStudio}
                </p>
              )}
            </article>
          );
        })}
      </div>
      {payMode === "test" ? <p className="plan-test-note">Test checkout — no real charge yet.</p> : null}
    </div>
  );
}
