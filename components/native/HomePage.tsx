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

          {/* An aside beside the tool's steps: the job in numbers, so the
              two-column section never leaves an empty half. */}
          <Sections
            sections={body.sections}
            checkedLabel={t.lastChecked}
            after={{
              tool: (
                <figure className="tool-aside" aria-label="The job in numbers">
                  <figcaption>The job in numbers</figcaption>
                  <dl>
                    <div>
                      <dt>Field groups</dt>
                      <dd>3</dd>
                    </div>
                    <div>
                      <dt>Formats read &amp; written</dt>
                      <dd>5</dd>
                    </div>
                    <div>
                      <dt>Uploads to a server</dt>
                      <dd>0</dd>
                    </div>
                  </dl>
                  <p>Every edit is checked by reading the metadata back from the downloaded file.</p>
                </figure>
              ),
            }}
          />

          <section className="section contact-section" id="contact-message">
            <div className="section-body">
              <h2>{t.contactMessageLabel}</h2>
              <ContactForm t={t} />
            </div>
          </section>

          <Faq title="Questions people ask" entries={body.faq} id="home-faq" />

          {closing ? (
            <section className="section back-to-tool">
              <div className="section-body">
                <a className="back-link" href="#editor">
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
