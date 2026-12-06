"use client";

import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { toolStrings } from "../../lib/tool-strings";
import { type PlanTier } from "../../lib/plans";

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
 * pricing contract's own data. Monthly billing only: the buy button goes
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
                <a
                  className="btn btn--primary plan-cta"
                  href={`/api/pay/checkout?plan=${tier.id}`}
                  data-shipsite-checkout="true"
                  data-product={tier.id}
                >
                  {formatMessage(toolStrings.planBuyCta, { plan: tier.name, price: money(tier.monthly) })}
                </a>
              )}
            </article>
          );
        })}
      </div>
      {process.env.NEXT_PUBLIC_BUILD_ENV !== "production" ? (
        <p className="plan-test-note">Test checkout — no real charge yet.</p>
      ) : null}
    </div>
  );
}
