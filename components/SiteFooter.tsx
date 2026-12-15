import Link from "next/link";

import { Brand } from "@/components/Brand";

const productLinks = [
  { href: "/#how", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#waitlist", label: "Waitlist" },
];

const legalLinks = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-muted/40">
      <div className="mx-auto max-w-app px-5 py-12 sm:px-6 lg:px-10">
        <div className="grid gap-10 md:grid-cols-[1fr_auto]">
          <div className="max-w-xs">
            <Brand />
            <p className="mt-4 text-ui leading-relaxed text-muted-foreground">
              Turn conversations into searchable knowledge and actionable
              outcomes. In development.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-12 sm:gap-20">
            {[
              { title: "Product", links: productLinks },
              { title: "Legal", links: legalLinks },
            ].map((group) => (
              <div key={group.title}>
                <h3 className="font-mono text-meta uppercase tracking-[0.14em] text-muted-foreground">{group.title}</h3>
                <ul className="mt-4 space-y-3">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link className="text-ui text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-foreground" href={link.href}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mt-12 flex flex-col justify-between gap-2 border-t border-border pt-6 font-mono text-meta text-muted-foreground sm:flex-row">
          <p>© 2026 Amet. All rights reserved.</p>
          <p>First release, web only. Built carefully.</p>
        </div>
      </div>
    </footer>
  );
}
