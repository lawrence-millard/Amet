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
        className="flex size-9 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors duration-150 ease-out-soft hover:text-foreground"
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
        className="absolute right-0 top-[calc(100%+0.5rem)] w-[calc(100vw-2.5rem)] max-w-sm border-y border-border bg-background px-5 py-2 shadow-overlay"
      >
        <nav aria-label="Mobile site" className="grid">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="border-b border-border py-3.5 text-body font-medium text-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-muted-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="grid">
          {children}
        </div>
      </div>
    </div>
  );
}
