import type { ReactNode } from "react";
import { FaqRow } from "./faq-row.tsx";
import PlanCheckoutButton from "./PlanCheckoutButton.tsx";

// The pieces every inner page is composed from. They render the approved copy
// in the order content/<page>.json puts it in: a page maps over `sections`, so
// the owner can reorder them from the Studio without touching this code.

export type Cta = {
  label: string;
  href: string;
  primary?: boolean;
  action?: string;
  product?: string;
};
export type ListEntry = string | { title?: string; body?: string };
export type PageTableRow =
  | (string | number)[]
  | { cells?: (string | number)[]; status?: string; recordKey?: string };

export type PageTable = {
  head?: string[];
  columns?: string[];
  rows?: PageTableRow[];
  caption?: string;
  lastCheckedAt?: string;
};

/** A row of a content table, whichever shape the copy writes it in. */
function cellsOf(row: PageTableRow): (string | number)[] {
  if (Array.isArray(row)) return row;
  return Array.isArray(row.cells) ? row.cells : [];
}
export type PageSection = {
  id: string;
  title?: string;
  body?: string;
  items?: ListEntry[];
  steps?: ListEntry[];
  table?: PageTable;
  anchors?: string[];
};
export type FaqEntry = { question: string; answer: string };
export type PageBody = {
  h1?: string;
  heroText?: string;
  eyebrow?: string;
  description?: string;
  ctas?: Cta[];
  sections?: PageSection[];
  faq?: FaqEntry[];
};

export function pageBody(content: unknown): PageBody {
  return (content ?? {}) as PageBody;
}

// Copy carries inline marks: [a link](/a/path/), **emphasis**, and `code`.
const TOKEN = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;

export function Inline({ text }: { text?: string }): ReactNode {
  if (!text) return null;
  const parts: ReactNode[] = [];
  const re = new RegExp(TOKEN);
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] && m[2]) {
      const external = /^https?:/i.test(m[2]);
      parts.push(
        <a key={`l${m.index}`} href={m[2]} {...(external ? { rel: "noreferrer" } : {})}>
          {m[1]}
        </a>,
      );
    } else if (m[3]) {
      parts.push(<strong key={`s${m.index}`}>{m[3]}</strong>);
    } else if (m[4]) {
      parts.push(
        <code key={`c${m.index}`} className="tag-code">
          {m[4]}
        </code>,
      );
    }
    last = m.index + m[0].length;
    if (re.lastIndex === m.index) re.lastIndex += 1;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

export function Paragraphs({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <>
      {text
        .split(/\n{2,}/)
        .map((chunk) => chunk.trim())
        .filter(Boolean)
        .map((chunk, i) => {
          if (isBulletChunk(chunk)) {
            const items = chunk
              .split("\n")
              .map((line) => line.replace(/^\s*-\s*/, "").trim())
              .filter(Boolean);
            return (
              <ul key={i}>
                {items.map((item, j) => (
                  <li key={j}>
                    <Inline text={item} />
                  </li>
                ))}
              </ul>
            );
          }
          return (
            <p key={i}>
              <Inline text={chunk.replace(/\s*\n\s*/g, " ").trim()} />
            </p>
          );
        })}
    </>
  );
}

export function PageHero({
  title,
  lead,
  cta,
}: {
  title?: string;
  lead?: string;
  cta?: Cta;
}) {
  return (
    <header className="page-hero">
      <h1>{title}</h1>
      {lead ? (
        <p className="page-lede">
          <Inline text={lead} />
        </p>
      ) : null}
      {cta ? (
        <p className="page-hero-action">
          {cta.action === "checkout" && cta.product ? (
            <span className="hero-checkout">
              <PlanCheckoutButton
                href={`/api/pay/checkout?plan=${cta.product}`}
                label={
                  cta.product === "pro"
                    ? "Get Pro — $2.99/month"
                    : cta.product === "studio"
                      ? "Get Studio — $6.99/month"
                      : cta.label
                }
                product={cta.product}
                ghost={!cta.primary}
              />
            </span>
          ) : (
            <a className={`btn ${cta.primary ? "btn--primary" : "btn--outline"}`} href={cta.href}>
              {cta.label}
            </a>
          )}
        </p>
      ) : null}
    </header>
  );
}

function TableBlock({ table, checkedLabel }: { table: PageTable; checkedLabel?: string }) {
  const rawColumns = (table as { columns?: unknown[] }).columns;
  const rawHead: unknown[] = (table.head ?? table.columns ?? []) as unknown[];
  const rows: PageTableRow[] = table.rows ?? [];
  if (!rawHead.length && !rows.length) return null;
  // Every row opens with its own name cell (th scope="row"), which the head
  // list does not carry: without a cell for that column the plan headers sit
  // over the wrong columns and the browser pads the header with an empty box.
  const widestRow = rows.reduce((n, row) => Math.max(n, cellsOf(row).length), 0);
  const rowLabelColumn = widestRow > rawHead.length;
  const head: unknown[] = rowLabelColumn ? ["", ...rawHead] : rawHead;
  const checked = (table as { source?: string }).source ? table.lastCheckedAt : undefined;
  let checkedText = "";
  if (checked) {
    const d = new Date(`${checked}T00:00:00Z`);
    checkedText = Number.isNaN(d.getTime())
      ? checked
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }
  const columnLabel = (c: number) => {
    const i = rowLabelColumn ? c - 1 : c;
    if (i < 0) return undefined;
    const label = rawColumns && rawColumns[i] != null ? rawColumns[i] : rawHead[i];
    return label != null ? String(label) : undefined;
  };
  return (
    <>
      <div className="table-wrap" tabIndex={0}>
        <table>
          {head.length ? (
            <thead>
              <tr>
                {head.map((h, i) => (
                  <th key={i} scope="col">
                    {rowLabelColumn && i === 0 ? <span className="sr-only">Feature</span> : <Inline text={String(h)} />}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {cellsOf(row).map((cell, c) =>
                  c === 0 ? (
                    <th key={c} scope="row">
                      <Inline text={String(cell)} />
                    </th>
                  ) : (
                    <td key={c} data-label={columnLabel(c)}>
                      <Inline text={String(cell)} />
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {checked ? (
        <p className="table-note">
          {checkedLabel ? `${checkedLabel} ` : ""}
          <time dateTime={checked}>{checkedText}</time>
        </p>
      ) : null}
    </>
  );
}

// A long list item runs as one paragraph and reads as a wall. When the copy
// marks a blank line, split it: the first chunk is the point, the rest the
// detail under it, and "- " lines become the item's own sub-points, so each
// item reads as itemized points a visitor can scan.
function isBulletChunk(chunk: string): boolean {
  return /^- /.test(chunk) && chunk.split("\n").every((line) => /^- /.test(line.trim()));
}

function Points({ chunk }: { chunk: string }) {
  const items = chunk
    .split("\n")
    .map((line) => line.replace(/^\s*-\s*/, "").trim())
    .filter(Boolean);
  return (
    <ul className="entry-points">
      {items.map((item, i) => (
        <li key={i}><Inline text={item} /></li>
      ))}
    </ul>
  );
}

function ItemBody({ text }: { text: string }) {
  const chunks = text.split(/\n\s*\n/).map((chunk) => chunk.trim()).filter(Boolean);
  if (chunks.length === 0) return null;
  if (chunks.length === 1 && !isBulletChunk(chunks[0])) return <p><Inline text={chunks[0]} /></p>;
  return (
    <>
      {chunks.map((chunk, i) =>
        isBulletChunk(chunk) ? (
          <Points key={i} chunk={chunk} />
        ) : i === 0 && chunks.length > 1 ? (
          <p key={i} className="entry-lead"><Inline text={chunk} /></p>
        ) : (
          <p key={i} className="entry-detail"><Inline text={chunk} /></p>
        ),
      )}
    </>
  );
}

function EntryList({ entries, steps }: { entries: ListEntry[]; steps: boolean }) {
  if (steps) {
    return (
      <ol className="step-list">
        {entries.map((entry, i) => {
          const e = typeof entry === "string" ? { title: entry } : entry;
          return (
            <li className="step" key={i}>
              <span className="step-num" aria-hidden="true">
                {i + 1}
              </span>
              <div className="step-text">
                {e.title ? <h3>{e.title}</h3> : null}
                {e.body ? <ItemBody text={e.body} /> : null}
              </div>
            </li>
          );
        })}
      </ol>
    );
  }
  return (
    <ul className="item-cards">
      {entries.map((entry, i) => {
        const e = typeof entry === "string" ? { title: entry } : entry;
        return (
          <li key={i}>
            {e.title ? <h3>{e.title}</h3> : null}
            {e.body ? <ItemBody text={e.body} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

export function Section({ section, checkedLabel, after }: { section: PageSection; checkedLabel?: string; after?: import("react").ReactNode }) {
  const entries = section.steps?.length ? section.steps : section.items ?? [];
  return (
    <section className="section" id={section.id}>
      {section.title ? (
        <div className="section-head">
          {/* Alternate anchor names a section is known by: a link to one of
              these ids lands on the same heading as the section's own id. */}
          {(section.anchors ?? []).map((alias) => (
            <span key={alias} id={alias} className="section-anchor" aria-hidden="true" />
          ))}
          <h2>{section.title}</h2>
        </div>
      ) : null}
      <div className="section-body">
        {section.body ? (
          <div className="prose">
            <Paragraphs text={section.body} />
          </div>
        ) : null}
        {entries.length ? <EntryList entries={entries} steps={Boolean(section.steps?.length)} /> : null}
        {section.table ? <TableBlock table={section.table} checkedLabel={checkedLabel} /> : null}
      </div>
      {after ? <div className="section-fig">{after}</div> : null}
    </section>
  );
}

// Every page renders its sections in the order the array gives them.
export function Sections({
  sections,
  checkedLabel, after }: {
  sections?: PageSection[];
  checkedLabel?: string; after?: Record<string, import("react").ReactNode> }) {
  if (!sections?.length) return null;
  return (
    <>
      {sections.map((section) => (
        <Section key={section.id} section={section} checkedLabel={checkedLabel} after={after?.[section.id]} />
      ))}
    </>
  );
}

export function Faq({
  title,
  body,
  entries,
  id,
}: {
  title?: string;
  body?: string;
  entries?: FaqEntry[];
  id?: string;
}) {
  if (!entries?.length) return null;
  return (
    <section className="section faq" id={id}>
      {title ? (
        <div className="section-head">
          <h2>{title}</h2>
        </div>
      ) : null}
      <div className="section-body faq-body">
        {body ? (
          <div className="prose">
            <Paragraphs text={body} />
          </div>
        ) : null}
        <div className="faq-list">
          {entries.map((entry, i) => (
            <FaqRow key={i} entry={entry} />
          ))}
        </div>
      </div>
    </section>
  );
}

// The page ends back at its own tool, with the tool's own verb.
export function BackToTool({ href, label }: { href: string; label: string }) {
  return (
    <section className="section back-to-tool">
      <div className="section-body">
        <a className="back-link" href={href}>
          {label}
        </a>
      </div>
    </section>
  );
}
