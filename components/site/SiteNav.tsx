"use client";

import { useEffect, useRef, useState } from "react";

// The site's navigation: one row of links on desktop, one menu button on a
// phone. It is the only client code in the chrome, so the pages stay static.
export function SiteNav({
  items,
  label,
  menuLabel,
}: {
  items: { href: string; label: string; current: boolean }[];
  label: string;
  menuLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement | null>(null);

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

  return (
    <div className="nav-drawer" data-open={open ? "1" : "0"} ref={drawerRef}>
      <button
        type="button"
        className="nav-toggle"
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="nav-toggle-bars" aria-hidden="true" />
        {menuLabel}
      </button>
      <nav className="nav-links" id="site-nav" aria-label={label}>
        {items.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={item.current ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
