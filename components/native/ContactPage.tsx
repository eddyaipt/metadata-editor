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

// The contact page: the form is where the eye lands. One short lede sits above
// it; beside the form the aside shows the one-line what-to-write intro, folds
// the per-message details behind "More options" and keeps the answer-time note
// under it, so the column carries content of its own. The rest of the copy
// follows in its order below the form.

type ContactPageProps = { config: SiteConfig; content?: unknown };

function Aside({ section, moreLabel }: { section?: PageSection; moreLabel: string }) {
  if (!section) return null;
  const items = section.items ?? [];
  return (
    <section
      className="contact-aside-inner"
      id={section.id}
      aria-labelledby={section.title ? `${section.id}-h` : undefined}
    >
      {section.title ? <h2 id={`${section.id}-h`}>{section.title}</h2> : null}
      {/* The one-line intro stays visible beside the form; the per-message
          details sit folded behind it, so the first screen keeps the inputs. */}
      {section.body ? <Paragraphs text={section.body} /> : null}
      {items.length ? (
        <details className="ss-tool-more">
          <summary>{moreLabel}</summary>
          <div className="ss-tool-part">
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
          </div>
        </details>
      ) : null}
    </section>
  );
}

export default function ContactPage({ config, content }: ContactPageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const sections = page.sections ?? [];
  const [first, second, ...rest] = sections;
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
              <Aside section={first} moreLabel={t.contactMoreOptions} />
              <Aside section={second} moreLabel={t.contactMoreOptions} />
            </aside>
          </div>
        </div>

        <div className="container page-prose">
          <Sections sections={rest} checkedLabel={t.lastChecked} />
          <Faq entries={page.faq} />
          <section className="section back-to-tool">
            <div className="section-body">
              <a className="back-link" href="/#editor">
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
