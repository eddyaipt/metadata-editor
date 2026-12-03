import type { SiteConfig } from "../../lib/site-config";
import { PLAN_TIERS } from "../../lib/plans";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import PricingCards, { type PriceTier } from "./pricing-cards";
import {
  Faq,
  PageHero,
  Paragraphs,
  Sections,
  pageBody,
  type ListEntry,
  type PageSection,
} from "./page-parts";

// The pricing page: what each plan costs today, what it includes, one
// comparison table and the questions buyers ask before paying. The numbers
// come from lib/plans.ts, the words from content/pricing.json, in its order.

type PricingPageProps = { config: SiteConfig; content?: unknown };

function tierBody(
  items: ListEntry[] | undefined,
  name: string,
  period: "month" | "year",
): string | undefined {
  const pureYearly = (title: string) => /year|annual/.test(title) && !/month/.test(title);
  const candidates = (items ?? []).filter((item): item is ListEntry & { title?: string; body?: string } => {
    if (typeof item === "string") return false;
    const title = (item.title ?? "").toLowerCase();
    return title.startsWith(name.toLowerCase());
  });
  if (!candidates.length) return undefined;
  if (period === "year") {
    const yearly = candidates.find((item) => pureYearly((item.title ?? "").toLowerCase()));
    return (yearly ?? candidates[0]).body;
  }
  const monthly = candidates.find((item) => !pureYearly((item.title ?? "").toLowerCase()));
  return (monthly ?? candidates[0]).body;
}

export default function PricingPage({ config, content }: PricingPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const planSection: PageSection | undefined = sections.find((s) => s.id === "plans");

  const tiers: PriceTier[] = PLAN_TIERS.map((tier) => ({
    id: tier.id,
    name: tier.name,
    monthly: tier.monthly,
    yearly: tier.yearly,
    monthlyBody: tierBody(planSection?.items, tier.name, "month"),
    yearlyBody: tierBody(planSection?.items, tier.name, "year"),
  }));

  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} currentPath="/pricing/" />
      <main id="main">
        <div className="container">
          <PageHero title={page.h1} lead={page.heroText} cta={primary} />
        </div>

        <div className="container page-prose">
          {sections.map((section) =>
            section.id === "plans" ? (
              <section className="section section--plans" key={section.id} id={section.id}>
                <div className="section-head">
                  {section.title ? <h2>{section.title}</h2> : null}
                </div>
                <div className="section-body">
                  <Paragraphs text={section.body} />
                  <PricingCards tiers={tiers} t={t} />
                </div>
              </section>
            ) : (
              <Sections key={section.id} sections={[section]} checkedLabel={t.lastChecked} />
            ),
          )}
          <Faq entries={page.faq} />
          <section className="section back-to-tool">
            <div className="section-body">
              <a className="btn btn--primary" href="/#editor">
                {t.openEditor}
              </a>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
