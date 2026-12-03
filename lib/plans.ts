// The plans the site publishes, in the numbers the pricing contract fixes.
// Shared by the pricing page and the Worker's /api/pay/plan so a page and the
// server can never disagree about a price.
//
// Sales are paused on this site (lib/site-config.json publicSalesAllowed is
// false): no checkout link is rendered and /api/pay/checkout is not offered.
// The tiers, their prices and what each allows are still published, because
// the free editor's one-photo-at-a-time limit is one of them.

export type PlanTier = {
  id: "free" | "pro" | "studio";
  name: string;
  /** US dollars a month, billed monthly. */
  monthly: number;
  /** US dollars a year, billed yearly (0 for the free plan). */
  yearly: number;
  /** Photos one batch may hold. */
  batch: number;
  /** Reports the plan can export, empty for free. */
  reports: string[];
  /** What the plan adds, in the order the card shows it. */
  adds: string[];
};

export const PLAN_TIERS: PlanTier[] = [
  {
    id: "free",
    name: "Free",
    monthly: 0,
    yearly: 0,
    batch: 1,
    reports: [],
    adds: [
      "Every field the photo carries: location, device, dates, rights, source",
      "Clear or rewrite any of them and save the whole file",
      "JPEG, PNG, WebP and TIFF written; HEIC, AVIF and RAW opened read-only",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    monthly: 7,
    yearly: 70,
    batch: 25,
    reports: ["CSV"],
    adds: [
      "25 photos in one batch, one result per photo, one save",
      "A CSV before-and-after report of every field that changed",
      "Everything in Free, and the same on-device processing",
    ],
  },
  {
    id: "studio",
    name: "Studio",
    monthly: 19,
    yearly: 190,
    batch: 200,
    reports: ["CSV", "JSON"],
    adds: [
      "200 photos in one batch",
      "The change report as CSV and as JSON for a script",
      "Everything in Pro",
    ],
  },
];

export function planById(id: string): PlanTier | undefined {
  return PLAN_TIERS.find((tier) => tier.id === id);
}

/** Whole percent saved by paying a year at once, against twelve monthly bills. */
export function yearlySavingPercent(tier: PlanTier): number {
  if (!tier.monthly) return 0;
  return Math.round((1 - tier.yearly / (tier.monthly * 12)) * 100);
}

/** The plan data /api/pay/plan answers with, and the pricing page renders. */
export function planContract() {
  return {
    currency: "USD",
    selling: false,
    plans: PLAN_TIERS.map((tier) => ({
      id: tier.id,
      name: tier.name,
      price_monthly_usd: tier.monthly,
      price_yearly_usd: tier.yearly,
      batch_photos: tier.batch,
      reports: tier.reports,
      adds: tier.adds,
    })),
  };
}
