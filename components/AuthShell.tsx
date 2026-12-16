import Link from "next/link";
import type { ReactNode } from "react";

import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";

export const clerkAppearance = {
  variables: {
    colorPrimary: "var(--primary)",
    colorText: "var(--foreground)",
    colorTextSecondary: "var(--muted-foreground)",
    colorBackground: "var(--card)",
    colorInputBackground: "var(--background)",
    colorInputText: "var(--foreground)",
    colorDanger: "var(--destructive)",
    colorNeutral: "var(--foreground)",
    borderRadius: "0.75rem",
    fontFamily: "var(--font-text)",
  },
  elements: {
    rootBox: "w-full",
    card: "w-full !border-0 !bg-transparent !p-0 !shadow-none",
    cardBox: "w-full !border-0 !shadow-none",
    headerTitle: "font-heading !text-[2rem] !leading-tight tracking-[-0.02em]",
    headerSubtitle: "!leading-relaxed",
    formButtonPrimary: "!rounded-sm !bg-primary !text-primary-foreground !shadow-none hover:!bg-primary/90",
    formFieldInput: "!rounded-sm !border-input !bg-background !text-foreground !shadow-none",
    socialButtonsBlockButton: "!rounded-sm !border-input !bg-card !text-foreground !shadow-none",
    footerActionLink: "!text-foreground",
    identityPreview: "!rounded-xl !border-border !bg-muted",
    alert: "!rounded-xl",
    dividerLine: "!bg-border",
    otpCodeFieldInput: "!rounded-lg !border-input !bg-background !text-foreground",
  },
} as const;

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[minmax(24rem,0.9fr)_1.1fr]">
      <aside className="hidden border-r border-border bg-muted/50 px-10 py-10 lg:flex lg:flex-col xl:px-14 xl:py-12">
        <Brand />
        <div className="my-auto max-w-md py-16">
          <p className="flex items-center gap-2 font-mono text-meta uppercase tracking-[0.14em] text-muted-foreground">
            <span className="size-1.5 bg-success" aria-hidden="true" />
            In development
          </p>
          <h1 className="mt-6 font-heading text-[clamp(2.75rem,4vw,4rem)] leading-[0.99] tracking-[-0.04em] text-foreground">
            <span className="block">What was said,</span>{" "}
            <span className="block pl-[6%]">what was decided,</span>{" "}
            <span className="block">what happens next.</span>
          </h1>
          <p className="mt-6 text-body leading-relaxed text-muted-foreground">
            Amet turns your meeting recordings into structured summaries,
            action items, and answers you can verify — so every conversation
            becomes a searchable part of your team&apos;s memory.
          </p>
          <ol className="mt-10 grid gap-4 border-t border-border pt-6">
            {["Bring the recording", "Read the meeting", "Ask, search, act"].map((step, index) => (
              <li key={step} className="flex items-center gap-3 text-ui font-medium text-muted-foreground">
                <span className="font-mono text-meta text-foreground">0{index + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </div>
        <p className="font-mono text-meta text-muted-foreground">First release, web only. Built carefully.</p>
      </aside>
      <div className="flex min-h-screen flex-col">
        <header className="flex h-20 items-center gap-2 border-b border-border px-5 sm:px-8 lg:border-b-0">
          <div className="lg:hidden"><Brand /></div>
          <Link href="/" className="ml-auto rounded-full px-3 py-2 text-ui font-medium text-muted-foreground no-underline transition-colors hover:bg-accent hover:text-foreground">
            Back to home
          </Link>
          <ThemeToggle />
        </header>
        <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8 sm:py-12">
          <div className="w-full max-w-[27.5rem]">{children}</div>
        </main>
        <footer className="px-5 pb-6 text-center font-mono text-meta text-muted-foreground lg:hidden">
          Amet · In development
        </footer>
      </div>
    </div>
  );
}
