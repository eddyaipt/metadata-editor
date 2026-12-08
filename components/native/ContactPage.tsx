import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import ContactForm from "../tool/ContactForm.tsx";
import {
  Faq,
  Inline,
  PageHero,
  Paragraphs,
  Sections,
  pageBody,
  type PageSection,
} from "./page-parts.tsx";

// The contact page: the form is where the eye lands and the approved copy sits
// beside it, so a visitor writes once with what a reply needs. The first
// section of the copy runs beside the form; the rest follows in its order.

type ContactPageProps = { config: SiteConfig; content?: unknown };

function Aside({ section }: { section?: PageSection }) {
  if (!section) return null;
  const items = section.items ?? [];
  return (
    <section
      className="contact-aside-inner"
      id={section.id}
      aria-labelledby={section.title ? `${section.id}-h` : undefined}
    >
      {section.title ? <h2 id={`${section.id}-h`}>{section.title}</h2> : null}
      <Paragraphs text={section.body} />
      {items.length ? (
        <ul className="aside-list">
          {items.map((item, i) => (
            <li key={i}>
              {typeof item === "string" ? (
                <Inline text={item} />
              ) : (
                <>
                  {item.title ? <strong>{item.title}</strong> : null}
                  {item.body ? (
                    <>
                      {" "}
                      <Inline text={item.body} />
                    </>
                  ) : null}
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export default function ContactPage({ config, content }: ContactPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const [first, ...rest] = sections;
  const primary = page.ctas?.find((cta) => cta.primary) ?? page.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} currentPath="/contact/" />
      <main id="main">
        <article>

        <div className="container">
          <PageHero title={page.h1} lead={page.heroText} cta={primary} />

          <div className="contact-grid">
            <div className="contact-form-card">
              <ContactForm t={t} />
            </div>
            <aside
              className="contact-aside"
              aria-labelledby={first?.title ? `${first.id}-h` : undefined}
            >
              <Aside section={first} />
            </aside>
          </div>
        </div>

        <div className="container page-prose">
          <Sections sections={rest} checkedLabel={t.lastChecked} />
          <Faq entries={page.faq} />
          <section className="section back-to-tool">
            <div className="section-body">
              <a className="btn btn--primary" href="/#editor">
                {t.openEditor}
              </a>
            </div>
          </section>
        </div>
      
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
