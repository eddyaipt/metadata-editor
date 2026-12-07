"use client";

import { useEffect, useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { toolStrings } from "../../lib/tool-strings";
import { type PlanTier } from "../../lib/plans";

/**
 * Which mode the Worker's payment keys run in, read for the test-checkout
 * note. The buy links themselves are always in the server HTML: every paid
 * tier (monthly and yearly alike) gets its own checkout anchor, and the
 * Worker answers a visitor whose keys are not bound with a plain message.
 */
type PayStatus = { mode: "unknown" | "test" | "live"; keysBound: boolean };

function usePayStatus(): PayStatus {
  const [status, setStatus] = useState<PayStatus>({ mode: "unknown", keysBound: false });
  useEffect(() => {
    let alive = true;
    fetch("/api/pay/status", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((next: { mode?: string; keysBound?: boolean }) => {
        if (alive)
          setStatus({
            mode: next && next.mode === "live" ? "live" : "test",
            keysBound: Boolean(next && next.keysBound),
          });
      })
      .catch(() => {
        if (alive) setStatus({ mode: "test", keysBound: false });
      });
    return () => {
      alive = false;
    };
  }, []);
  return status;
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
 * pricing contract's own data: Free $0; Pro $2.99 a month or $29 a year;
 * Studio $6.99 a month or $69 a year. Each paid tier's buy button goes
 * straight to the hosted checkout for that tier
 * (/api/pay/checkout?plan=<tier id>), the monthly and the yearly tier alike;
 * a visitor who is not signed in is redirected through Google sign-in first
 * by the Worker.
 */
export default function PricingCards({
  tiers,
  t,
}: {
  tiers: PlanTier[];
  t: UiStrings;
}) {
  const pay = usePayStatus();
  return (
    <div className="price-block">
      <div className="plans">
        {tiers.map((tier) => {
          const free = tier.monthly === 0;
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
              {free ? null : tier.yearly > 0 ? (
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
              ) : (
                <>
                  <a
                    className="btn btn--primary plan-cta"
                    href={`/api/pay/checkout?plan=${tier.id}`}
                    data-shipsite-checkout="true"
                    data-product={tier.id}
                  >
                    {formatMessage(toolStrings.planBuyCta, { plan: tier.name, price: money(tier.monthly) })}
                  </a>
                  {tier.yearly > 0 ? (
                    <a
                      className="plan-cta plan-cta--yearly"
                      href={`/api/pay/checkout?plan=${tier.id}-annual`}
                      data-shipsite-checkout="true"
                      data-product={`${tier.id}-annual`}
                    >
                      {formatMessage(t.planBilledYearly, { price: money(tier.yearly) })}
                    </a>
                  ) : null}
                </>
              )}
            </article>
          );
        })}
      </div>
      <p className="plan-manage">
        <a href="/api/pay/portal" data-shipsite-billing-portal="true">
          Manage or cancel your subscription
        </a>{" "}
        — sign in with the account you paid with and Waffo's billing portal opens.
      </p>
      {pay.mode === "test" && pay.keysBound ? (
        <p className="plan-test-note">Test checkout — no real charge yet.</p>
      ) : null}
    </div>
  );
}
