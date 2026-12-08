import MetadataEditor from "../tool/MetadataEditor.tsx";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageRendererProps } from "./types.ts";
import { Faq, Inline, Sections, pageBody } from "./page-parts.tsx";
import ContactForm from "../tool/ContactForm.tsx";

// The home: the headline and one sentence set as a masthead, the editor itself
// as the first screen's subject, then the questions a photographer asks while
// looking at the result of it. The sections render in the order
// content/home.json gives them.
export default function HomePage({ content, config }: PageRendererProps) {
  const body = pageBody(content);
  const language = config.language || "en";
  const t = uiStringsFor(language);
  const closing = body.ctas?.find((cta) => cta.primary) ?? body.ctas?.[0];
  return (
    <>
      <SiteHeader config={config} currentPath="/" />
      <main id="main">
        <div className="container">
          <div className="first-screen">
            <h1 className="masthead">{body.h1}</h1>
            <p className="lede">
              <Inline text={body.heroText} />
            </p>

            <div id="editor">
              <MetadataEditor t={t} />
            </div>
          </div>

          <Sections sections={body.sections} checkedLabel={t.lastChecked} />
          <Faq title="Questions before you start" entries={body.faq} id="home-faq" />

          <section className="section contact-section" id="contact-message">
            <div className="section-body">
              <h2>{t.contactMessageLabel}</h2>
              <ContactForm t={t} />
            </div>
          </section>

          {closing ? (
            <section className="section back-to-tool">
              <div className="section-body">
                <a className="btn btn--primary" href="#editor">
                  {closing.label}
                </a>
              </div>
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
