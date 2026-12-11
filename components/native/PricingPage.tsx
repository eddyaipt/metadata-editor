import type { SiteConfig } from "../../lib/site-config";
import { PLAN_TIERS } from "../../lib/plans";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import PricingCards from "./pricing-cards.tsx";
import { CheckoutRecovery } from "./CheckoutRecovery.tsx";
import { Faq, PageHero, Paragraphs, Sections, pageBody, type PageSection } from "./page-parts.tsx";

// The pricing page: what each plan costs today, what it includes, one
// comparison table and the questions buyers ask before paying. The numbers
// come from lib/plans.ts, the words from content/pricing.json, in its order.

type PricingPageProps = { config: SiteConfig; content?: unknown };

export default function PricingPage({ config, content }: PricingPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} currentPath="/pricing/" />
      <main id="main" className="pricing-page">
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
                <PricingCards tiers={PLAN_TIERS} t={t} />
                <CheckoutRecovery />
                {section.body ? (
                  <div className="plans-body">
                    <Paragraphs text={section.body} />
                  </div>
                ) : null}
              </section>
            ) : (
              <Sections key={section.id} sections={[section] as PageSection[]} checkedLabel={t.lastChecked} />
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
