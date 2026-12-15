"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

const links = [
  { href: "/#how", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#faq", label: "FAQ" },
];

export function MobileNav({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    panelRef.current?.querySelector<HTMLElement>("a")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative md:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={open}
        aria-controls="mobile-site-menu"
        onClick={() => setOpen((current) => !current)}
        className="flex size-10 cursor-pointer items-center justify-center rounded-full border border-transparent text-muted-foreground transition-colors duration-150 ease-out-soft hover:border-border hover:bg-accent hover:text-foreground"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
      </button>
      <div
        ref={panelRef}
        id="mobile-site-menu"
        hidden={!open}
        onClickCapture={(event) => {
          if ((event.target as HTMLElement).closest("a, button")) {
            setOpen(false);
          }
        }}
        className="absolute right-0 top-[calc(100%+0.75rem)] w-72 rounded-2xl border border-border bg-card p-3 shadow-overlay"
      >
        <p className="px-3 pb-2 pt-1 font-mono text-meta uppercase tracking-[0.14em] text-muted-foreground">Navigate</p>
        <nav aria-label="Mobile site" className="grid gap-1">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-xl px-3 py-3 text-body font-medium text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="mt-2 grid gap-2 border-t border-border pt-3">
          {children}
        </div>
      </div>
    </div>
  );
}
