import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Faq, PageHero, Sections, pageBody } from "./page-parts";

// The legal reading pages (privacy, terms, cookies, refund policy): a
// headline, the lede, the policy's sections in the copy's order, and the
// questions at the end. One reading-page layout on purpose — these four
// pages are read the same way, skimmed by section heading.
type PolicyPageProps = { config: SiteConfig; content?: unknown };

export default function PolicyPage({ config, content }: PolicyPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container">
          <PageHero title={page.h1} lead={page.heroText} cta={primary} />
        </div>
        <div className="container page-prose">
          <Sections sections={page.sections ?? []} checkedLabel={t.lastChecked} />
          <Faq entries={page.faq} />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
