"use client";

import { useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { toolStrings } from "../../lib/tool-strings";
import { yearlySavingPercent, type PlanTier } from "../../lib/plans";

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
 * The three plan cards and the monthly/yearly switch. Every figure comes from
 * lib/plans.ts, which is the pricing contract's own data: the big number is
 * what the buyer pays today (a yearly plan shows its monthly equivalent and
 * the amount billed once a year).
 *
 * The site launches free first (lib/site-config.json freeFirstLaunch): the
 * paid tiers are shown and compared but nothing on this page takes money
 * yet, so no card carries a checkout link — its button opens the comparison
 * table instead, and says in words that the tier is not on sale.
 */
export default function PricingCards({
  tiers,
  t,
  compareHref,
}: {
  tiers: PlanTier[];
  t: UiStrings;
  compareHref: string;
}) {
  const [period, setPeriod] = useState<"month" | "year">("month");
  const yearly = period === "year";

  return (
    <div className="price-block">
      <div className="price-period" role="group" aria-label={t.billingLabel}>
        <button type="button" className="chip" aria-pressed={!yearly} onClick={() => setPeriod("month")}>
          {t.billingMonthly}
        </button>
        <button type="button" className="chip" aria-pressed={yearly} onClick={() => setPeriod("year")}>
          {t.billingYearly}
        </button>
      </div>

      <div className="plans">
        {tiers.map((tier) => {
          const free = tier.monthly === 0;
          const perMonth = yearly && !free ? tier.yearly / 12 : tier.monthly;
          return (
            <article key={tier.id} className={`plan plan--${tier.id}`}>
              <div className="plan-head">
                <h2 className="plan-name">{tier.name}</h2>
                {tier.id === "pro" ? (
                  <span className="plan-badge">{toolStrings.planRecommended}</span>
                ) : free ? null : (
                  <span className="plan-badge plan-badge--quiet">{toolStrings.planComingSoon}</span>
                )}
              </div>
              <p className="plan-price">
                <span className="plan-figure">{money(perMonth)}</span>
                <span className="plan-per">{free ? t.planFreeUnit : t.planPerMonth}</span>
              </p>
              {yearly && !free ? (
                <>
                  <p className="plan-then">{formatMessage(t.planBilledYearly, { price: money(tier.yearly) })}</p>
                  <p className="plan-then">{formatMessage(t.planSave, { percent: yearlySavingPercent(tier) })}</p>
                </>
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
                  <a className="btn btn--outline plan-cta" href={compareHref}>
                    {formatMessage(toolStrings.planComingSoonCta, { plan: tier.name })}
                  </a>
                  <p className="plan-coming-soon-note">
                    {formatMessage(tier.id === "studio" ? toolStrings.planComingSoonNoteAlt : toolStrings.planComingSoonNote, { plan: tier.name })}
                  </p>
                </>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
