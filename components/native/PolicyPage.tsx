import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { Faq, PageHero, Sections, pageBody } from "./page-parts.tsx";

// A legal page (privacy, terms, cookies, refunds): the policy in the approved
// order, set in one reading column, with the way back into the editor at the
// end. Nothing is invented; the copy in content/<page>.json is the whole page.

type PolicyPageProps = {
  config: SiteConfig;
  content?: unknown;
  route?: { path: string };
};

export default function PolicyPage({ config, content, route }: PolicyPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const path = route?.path ?? "/privacy/";

  return (
    <>
      <SiteHeader config={config} currentPath={path} />
      <main id="main">
        <article>

        <div className="container">
          <div className="legal">
            <div className="legal-body">
              <PageHero title={page.h1} lead={page.heroText} />
              <Sections sections={page.sections ?? []} checkedLabel={t.lastChecked} />
              {/* Faq already renders its own <section class="section faq"> with
                  the page's one measure; wrapping it in another section indents
                  it 40px off the page's left edge. */}
              <Faq entries={page.faq} />
              <section className="section back-to-tool">
                <div className="section-body">
                  <a className="btn btn--primary" href="/#editor">
                    {t.openEditor}
                  </a>
                </div>
              </section>
            </div>
          </div>
        </div>
      
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
