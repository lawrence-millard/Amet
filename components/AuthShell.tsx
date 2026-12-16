import Link from "next/link";
import type { ReactNode } from "react";

import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[minmax(25rem,0.95fr)_1.05fr]">
      <aside className="hidden border-r border-border px-10 py-8 lg:flex lg:flex-col xl:px-14 xl:py-10">
        <Brand />
        <div className="my-auto max-w-lg py-14">
          <p className="font-mono text-meta uppercase tracking-[0.14em] text-muted-foreground">Amet / Meeting memory</p>
          <p className="mt-7 font-heading text-[clamp(3rem,4.5vw,4.75rem)] leading-[0.98] tracking-[-0.045em] text-foreground">
            What was said, what was decided, what happens next.
          </p>
          <p className="mt-7 max-w-md text-body leading-relaxed text-muted-foreground">
            Your meetings become structured summaries, clear actions, and answers you can trace to the exact passage.
          </p>
          <ol className="mt-10 border-t border-border">
            {["Bring the recording", "Read the meeting", "Ask, search, act"].map((step, index) => (
              <li key={step} className="grid grid-cols-[2rem_1fr] gap-3 border-b border-border py-4 text-ui text-muted-foreground">
                <span className="font-mono text-meta text-foreground">0{index + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </div>
        <p className="font-mono text-meta text-muted-foreground">First release, web only. Built carefully.</p>
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="flex h-16 items-center gap-3 border-b border-border px-5 sm:px-8 lg:px-10">
          <div className="lg:hidden"><Brand /></div>
          <Link href="/" className="ml-auto rounded-sm px-2 py-2 text-ui text-muted-foreground no-underline underline-offset-4 outline-none transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            Back to home
          </Link>
          <ThemeToggle />
        </header>
        <main className="flex-1 px-5 py-10 sm:px-8 sm:py-12 lg:px-12 lg:py-14 xl:px-16">
          <div className="mx-auto w-full max-w-[30rem] lg:mx-0 lg:ml-[8%]">{children}</div>
        </main>
        <footer className="px-5 pb-6 text-center font-mono text-meta text-muted-foreground lg:hidden">
          Amet · In development
        </footer>
      </div>
    </div>
  );
}
