import type { SiteConfig } from "../../lib/site-config";
import { PLAN_TIERS } from "../../lib/plans";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import {
  Faq,
  PageHero,
  Paragraphs,
  Sections,
  pageBody,
} from "./page-parts";

// The pricing page: three monthly plans side by side (the contract has no
// annual billing), what each includes, one comparison table, and the money
// questions. Prices come from lib/plans.ts, the words from
// content/pricing.json. Every paid card's button is a checkout link straight
// to that plan's checkout.
type PricingPageProps = { config: SiteConfig; content?: unknown };

export default function PricingPage({ config, content }: PricingPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const planSection = sections.find((s) => s.id === "plans");
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} />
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
                  <div className="plan-cards">
                    {PLAN_TIERS.map((tier) => (
                      <article className={`plan-card${tier.mostPopular ? " plan-card--popular" : ""}`} key={tier.id}>
                        <h3 className="plan-name">{tier.name}</h3>
                        <p className="plan-price">
                          <span className="plan-figure">
                            {tier.priceUsd === 0 ? "$0" : `$${tier.priceUsd.toFixed(2)}`}
                          </span>
                          <span className="plan-period">/month</span>
                        </p>
                        {tier.mostPopular ? <p className="plan-flag">Most photographers pick this</p> : null}
                        <ul className="plan-list">
                          {tier.entitlements.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                        {tier.id === "free" ? (
                          <a className="btn btn--outline" href="/#editor">
                            {t.openEditor}
                          </a>
                        ) : (
                          // The site launches free first: until the owner's live
                          // payment keys are connected nothing is for sale, so the
                          // paid cards say so and point at the comparison table.
                          <>
                            <p className="plan-soon">Coming soon</p>
                            <a className="btn btn--outline" href="#comparison">
                              {`Preview ${tier.name} — $${tier.priceUsd.toFixed(2)}/month`}
                            </a>
                          </>
                        )}
                      </article>
                    ))}
                  </div>
                </div>
              </section>
            ) : section.id === "comparison" ? (
              <section className="section" key={section.id} id={section.id}>
                <div className="section-head">
                  {section.title ? <h2>{section.title}</h2> : null}
                </div>
                <div className="section-body">
                  <Paragraphs text={section.body} />
                  <div className="table-wrap">
                    <table>
                      <caption>What each plan allows, per month unless it says otherwise</caption>
                      <thead>
                        <tr>
                          <th scope="col">Limit</th>
                          <th scope="col">Free</th>
                          <th scope="col">Pro</th>
                          <th scope="col">Studio</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <th scope="row">Files per batch</th>
                          <td>1</td>
                          <td>25</td>
                          <td>200</td>
                        </tr>
                        <tr>
                          <th scope="row">Batch runs</th>
                          <td>—</td>
                          <td>30</td>
                          <td>200</td>
                        </tr>
                        <tr>
                          <th scope="row">Saved presets</th>
                          <td>—</td>
                          <td>10</td>
                          <td>50</td>
                        </tr>
                        <tr>
                          <th scope="row">Report exports</th>
                          <td>—</td>
                          <td>CSV</td>
                          <td>CSV and JSON</td>
                        </tr>
                        <tr>
                          <th scope="row">Billing</th>
                          <td>Free</td>
                          <td>$2.99/month</td>
                          <td>$6.99/month</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            ) : (
              <Sections key={section.id} sections={[section]} checkedLabel={t.lastChecked} />
            ),
          )}
          <Faq entries={page.faq} id="faq" />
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
