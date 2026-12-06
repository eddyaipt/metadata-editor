"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { AccountArea } from "@/components/AccountArea";

const BRAND_MARK = (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <rect x="14" y="8" width="36" height="48" rx="3" fill="none" stroke="#161A18" strokeWidth="5" />
    <path d="M22 20h20M22 29h20M22 38h12" stroke="#161A18" strokeWidth="5" strokeLinecap="round" />
    <path d="M19 47 46 38" stroke="#CE1A10" strokeWidth="7" strokeLinecap="round" />
  </svg>
);

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname();
  const current = currentPath ?? pathname ?? "";
  const logo = config.brandLogo;
  return (
    <header className="site-header">
      <div className="container">
        <Link className="brand" href="/">
          {logo ? <img className="brand-logo" src={logo} alt="" width={28} height={28} /> : BRAND_MARK}
          {config.brandName}
        </Link>
        <nav aria-label="Primary">
          <ul className="nav-links">
            {config.nav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} aria-current={item.href === current ? "page" : undefined}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link className="btn btn--outline header-action" href="/#tool">
          Choose a photo
        </Link>
        <AccountArea />
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="cols">
          {(config.footerGroups ?? []).map((group) => (
            <div key={group.title}>
              <b>{group.title}</b>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {config.footerNote ? <p className="footer-note">{config.footerNote}</p> : null}
        <p className="footer-small">
          © {new Date().getFullYear()} {config.brandName}. Independent and not affiliated with ExifTool, IPTC, C2PA or any camera maker. Last updated{" "}
          <time dateTime={new Date().toISOString().slice(0, 10)}>
            {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
          </time>
          .
        </p>
      </div>
    </footer>
  );
}
