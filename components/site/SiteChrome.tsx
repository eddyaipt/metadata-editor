"use client";

import { usePathname } from "next/navigation";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteNav } from "./SiteNav";

// The site's own header and footer. The platform writes no chrome: everything
// here is this site's code, drawn in the design system's tokens.

type NavLink = { label: string; href: string };
type FooterGroup = { title?: string; heading?: string; links?: NavLink[]; items?: NavLink[] };

type ChromeConfig = {
  brandName?: string;
  brandLogo?: string | null;
  nav?: NavLink[];
  footerGroups?: FooterGroup[];
  footerNote?: string;
  language?: string;
};

function chromeConfig(config: SiteConfig | undefined): ChromeConfig {
  return (config ?? {}) as unknown as ChromeConfig;
}

function normalized(path: string | undefined): string {
  if (!path) return "/";
  return path.endsWith("/") || path.includes("#") || path.includes("?") ? path : `${path}/`;
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const c = chromeConfig(config);
  const t = uiStringsFor(c.language ?? "en");
  const pathname = usePathname();
  const here = normalized(currentPath ?? pathname);
  const nav = c.nav ?? [];

  return (
    <>
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <header className="site-header">
        <div className="container site-header-inner">
          <a className="brand" href="/" aria-label={t.brandHome}>
            {c.brandLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="brand-logo" src={c.brandLogo} alt="" width={30} height={30} />
            ) : null}
            <span className="brand-name">{c.brandName}</span>
          </a>
          <SiteNav
            label={t.navLabel}
            menuLabel={t.menuLabel}
            items={nav.map((link) => ({
              href: link.href,
              label: link.label,
              current: normalized(link.href) === here,
            }))}
          />
          <a className="header-cta btn btn--outline" href="/#editor">
            {t.openEditor}
          </a>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const c = chromeConfig(config);
  const t = uiStringsFor(c.language ?? "en");
  const groups = (c.footerGroups ?? []).map((group) => ({
    title: group.title ?? group.heading ?? "",
    links: group.links ?? group.items ?? [],
  }));

  return (
    <footer className="site-footer">
      <div className="container site-footer-inner">
        <div className="footer-brand">
          <a className="brand" href="/" aria-label={t.brandHome}>
            {c.brandLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="brand-logo" src={c.brandLogo} alt="" width={26} height={26} />
            ) : null}
            <span className="brand-name">{c.brandName}</span>
          </a>
          {c.footerNote ? <p className="footer-note">{c.footerNote}</p> : null}
        </div>
        {groups.map((group) => (
          <div className="footer-group" key={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container footer-base">
        <p>{t.footerRunsOnDevice}</p>
        <p className="footer-updated">
          {t.footerUpdated}{" "}
          <time dateTime="2026-12-03">{t.footerUpdatedDate}</time>
        </p>
        <p>
          <a href="https://shipsite.ai" rel="noreferrer">
            {t.footerBuiltWith}
          </a>
        </p>
      </div>
    </footer>
  );
}
