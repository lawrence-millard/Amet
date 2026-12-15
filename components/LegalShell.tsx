import type { ReactNode } from "react";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export function LegalShell({
  title,
  description,
  notice,
  sections,
  children,
}: {
  title: ReactNode;
  description: ReactNode;
  notice: ReactNode;
  sections: { id: string; title: string }[];
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <div role="note" className="border-b border-warning/32 bg-warning/10 px-5 py-3 text-center text-ui-sm font-semibold text-warning-foreground sm:px-6">
          {notice}
        </div>
        <header className="border-b border-border bg-muted/50">
          <div className="mx-auto max-w-app px-5 py-12 sm:px-6 sm:py-16 lg:px-10">
            <p className="font-mono text-meta uppercase tracking-[0.16em] text-muted-foreground">Amet / Legal</p>
            <h1 className="mt-4 font-heading text-[clamp(2.5rem,5vw,3.75rem)] leading-[1.05] tracking-[-0.02em] text-foreground">{title}</h1>
            <p className="mt-5 max-w-2xl text-body leading-relaxed text-muted-foreground">{description}</p>
          </div>
        </header>
        <div className="mx-auto grid max-w-app gap-10 px-5 py-12 sm:px-6 sm:py-16 lg:grid-cols-[11rem_minmax(0,44rem)] lg:justify-center lg:gap-14 lg:px-10">
          <aside className="hidden lg:block">
            <nav aria-label="On this page" className="sticky top-28 border-l border-border pl-4">
              <p className="font-mono text-meta uppercase tracking-[0.14em] text-muted-foreground">On this page</p>
              <ul className="mt-4 space-y-2.5">
                {sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`} className="text-ui-sm leading-relaxed text-muted-foreground no-underline transition-colors hover:text-foreground">
                      {section.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
          <article className="max-w-reading">{children}</article>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
