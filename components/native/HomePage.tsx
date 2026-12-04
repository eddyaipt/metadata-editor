import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import MetadataEditor from "../tool/MetadataEditor";
import { FieldSheet, FileMap } from "./home-figures";
import { Faq, Inline, Sections, pageBody } from "./page-parts";

// The home page: the editor is the page. The headline and one promise stand
// above it, the approved copy follows it in the array order content/home.json
// gives, and the page closes back at the tool's own input.
type HomePageProps = {
  config: SiteConfig;
  content?: unknown;
};

// The approved hero text is three promises in one field. The first sentence
// leads above the tool (the page's one line of explanation); the rest is set
// directly under the tool, where a visitor who has seen the editor reads it.
function splitLead(text?: string): { lead?: string; rest?: string } {
  if (!text) return {};
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  let lead = "";
  for (const sentence of sentences) {
    if (lead && lead.length + 1 + sentence.length > 240) break;
    lead = lead ? `${lead} ${sentence}` : sentence;
  }
  const rest = text.slice(lead.length).trim();
  return { lead, rest: rest || undefined };
}

export default function HomePage({ config, content }: HomePageProps) {
  const t = uiStringsFor((config as { language?: string }).language ?? "en");
  const page = pageBody(content);
  const { lead, rest } = splitLead(page.heroText);
  const reopen = page.ctas?.find((cta) => cta.primary)?.label ?? page.ctas?.[0]?.label;

  return (
    <>
      <SiteHeader config={config} currentPath="/" />
      <main id="main">
        <section className="hero container">
          <h1>{page.h1}</h1>
          {lead ? (
            <p className="hero-lead">
              <Inline text={lead} />
            </p>
          ) : null}
        </section>

        <section className="tool-section container" id="editor">
          <MetadataEditor t={t} plan="free" />
          {rest ? (
            <p className="tool-footnote">
              <Inline text={rest} />
            </p>
          ) : null}
          <p className="tool-footnote">
            Not sure which block holds the copyright or the shooting data?{" "}
            <a href="/metadata-standards/">EXIF vs IPTC vs XMP: what each block in your photo actually says</a>.
          </p>
        </section>

        <div className="container page-prose">
          <Sections sections={page.sections} checkedLabel={t.lastChecked}
          after={{
            tool: <FileMap language={(page as { language?: string }).language ?? "en"} />,
            "fields-by-group": <FieldSheet language={(page as { language?: string }).language ?? "en"} />,
          }}
        />
          <Faq entries={page.faq} />
          {reopen ? (
            <section className="section back-to-tool">
              <div className="section-body">
                <a className="btn btn--primary" href="#editor">
                  {reopen}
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
