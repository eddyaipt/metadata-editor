import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import ContactForm from "../tool/ContactForm";
import { Faq, PageHero, Sections, pageBody } from "./page-parts";

// The contact page: the form where the eye lands, what to send for which
// kind of request, then the questions. The form posts to the site's own
// Worker, which stores the message in D1.
type ContactPageProps = { config: SiteConfig; content?: unknown };

export default function ContactPage({ config, content }: ContactPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container">
          <PageHero title={page.h1} lead={page.heroText} cta={primary} />
        </div>

        <div className="container page-prose">
          <section className="section" id="contact-form">
            <div className="section-body">
              <ContactForm t={t} />
            </div>
          </section>
          <Sections sections={sections} checkedLabel={t.lastChecked} />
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
