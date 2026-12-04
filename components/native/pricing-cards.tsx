"use client";

import { useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { toolStrings } from "../../lib/tool-strings";

export type PriceTier = {
  id: string;
  name: string;
  monthly: number;
  yearly: number;
  monthlyBody?: string;
  yearlyBody?: string;
};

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

export default function PricingCards({ tiers, t }: { tiers: PriceTier[]; t: UiStrings }) {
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
          const body = yearly ? tier.yearlyBody ?? tier.monthlyBody : tier.monthlyBody;
          const saving = tier.monthly > 0 ? Math.round((1 - tier.yearly / 12 / tier.monthly) * 100) : 0;
          return (
            <article key={tier.id} className="plan">
              <h2>{tier.name}</h2>
              {free ? null : (
                <p className="plan-badge">
                  {toolStrings.planComingSoon}
                  {tier.name === "Pro" ? <span className="plan-rank"> · Most popular</span> : null}
                </p>
              )}
              <p className="plan-price">
                <span className="plan-figure">{money(perMonth)}</span>
                <span className="plan-per">{free ? t.planFreeUnit : t.planPerMonth}</span>
              </p>
              {yearly && !free ? (
                <>
                  <p className="plan-then">{formatMessage(t.planBilledYearly, { price: money(tier.yearly) })}</p>
                  <p className="plan-then">{formatMessage(t.planSave, { percent: saving })}</p>
                </>
              ) : null}
              {body ? <p className="plan-who">{body}</p> : null}
              {free ? (
                <a className="btn btn--primary" href="/#editor">
                  {t.openEditor}
                </a>
              ) : (
                <a className="btn btn--outline" href="#comparison">
                  {formatMessage(toolStrings.planComingSoonCta, { plan: tier.name })}
                </a>
              )}
            </article>
          );
        })}
      </div>
      {tiers.some((tier) => tier.monthly > 0) ? <p className="plan-note">{t.planNotOnSale}</p> : null}
    </div>
  );
}
