"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { trackPageView } from "../native/site-events.ts";
import { Analytics } from "./Analytics.tsx";
import { AccountArea } from "../AccountArea.tsx";
import { CheckoutRecovery } from "../native/CheckoutRecovery.tsx";

// The site's own header and footer. The platform writes no chrome: everything
// here is this site's code, drawn in the design system's tokens.

function normalized(path: string | undefined | null): string {
  if (!path) return "/";
  const clean = path.split("#")[0].split("?")[0];
  return clean.endsWith("/") ? clean : `${clean}/`;
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname() ?? "/";
  const language = (config as { language?: string }).language ?? "en";
  const t = uiStringsFor(language);
  const here = normalized(currentPath ?? pathname);
  const nav = config.nav ?? [];
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!root.dataset.theme) {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem("theme");
      } catch {
        // Private mode: nothing stored is fine.
      }
      root.dataset.theme =
        stored === "light" || stored === "dark"
          ? stored
          : window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light";
    }
    setTheme(root.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  const toggleTheme = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Private mode: the choice just is not remembered.
    }
    setTheme(next);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && drawerRef.current && !drawerRef.current.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const path = usePathname();
  useEffect(() => {
    trackPageView();
  }, [path]);

  return (
    <>
      <Analytics />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
      <div className="container site-header-inner">
        <a className="brand" href="/" aria-label={t.brandHome}>
          {config.brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="brand-logo" src={config.brandLogo} alt="" width={30} height={30} />
          ) : null}
          <span className="brand-name">{config.brandName}</span>
        </a>
        <div className="nav-drawer" data-open={open ? "1" : "0"} ref={drawerRef}>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={open}
            aria-controls="site-nav"
            onClick={() => setOpen((value) => !value)}
          >
            <span className="nav-toggle-bars" aria-hidden="true" />
            {t.menuLabel}
          </button>
          <nav className="nav-links" id="site-nav" aria-label={t.navLabel}>
            {nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                aria-current={normalized(item.href) === here ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </a>
            ))}
            {/* The phone menu's account area, inside the opened menu. */}
            <div className="nav-account nav-account--mobile">
              <AccountArea layout="list" />
            </div>
          </nav>
        </div>
        {/* The header's account area: Sign in, then the avatar and its menu. */}
        <div className="nav-account nav-account--desktop">
          <AccountArea />
        </div>
        <button
          type="button"
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        >
          {theme === "dark" ? t.themeLightLabel : t.themeDarkLabel}
        </button>
      </div>
      </header>
      <div className="container recovery-wrap">
        <CheckoutRecovery />
      </div>
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const language = (config as { language?: string }).language ?? "en";
  const t = uiStringsFor(language);
  const groups = config.footerGroups ?? [];

  return (
    <footer className="site-footer">
      <div className="container site-footer-inner">
        <div className="footer-brand">
          <a className="brand" href="/" aria-label={t.brandHome}>
            {config.brandLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="brand-logo" src={config.brandLogo} alt="" width={26} height={26} />
            ) : null}
            <span className="brand-name">{config.brandName}</span>
          </a>
          {config.footerNote ? <p className="footer-note">{config.footerNote}</p> : null}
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
      </div>
    </footer>
  );
}
