import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";

import { ThemeToggle } from "@/components/ThemeToggle";
import { WaitlistCtaLink } from "@/components/WaitlistCtaLink";

function AuthControls() {
  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button className="hidden rounded-md px-3 py-2 text-ui font-medium text-ink-2 transition-colors duration-150 ease-out-soft hover:bg-surface-2 hover:text-ink sm:inline-flex sm:h-9 sm:items-center cursor-pointer">
            Sign in
          </button>
        </SignInButton>
        <WaitlistCtaLink
          source="header"
          className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-ui font-medium text-accent-on no-underline transition-colors duration-150 ease-out-soft hover:bg-accent-strong active:translate-y-px"
        >
          Join the waitlist
        </WaitlistCtaLink>
      </Show>
      <Show when="signed-in">
        <UserButton
          appearance={{
            elements: {
              userButtonBox: "flex items-center gap-2",
            },
          }}
        />
      </Show>
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-app items-center justify-between gap-4 px-6 lg:px-10">
        <Link
          href="/"
          className="font-display text-lead text-ink no-underline"
          aria-label="Amet home"
        >
          Amet<span className="text-accent">.</span>
        </Link>
        <nav aria-label="Site" className="hidden items-center gap-7 md:flex">
          <Link
            className="text-ui font-medium text-ink-2 no-underline transition-colors duration-150 ease-out-soft hover:text-ink"
            href="/#how"
          >
            How it works
          </Link>
          <Link
            className="text-ui font-medium text-ink-2 no-underline transition-colors duration-150 ease-out-soft hover:text-ink"
            href="/#features"
          >
            Features
          </Link>
          <Link
            className="text-ui font-medium text-ink-2 no-underline transition-colors duration-150 ease-out-soft hover:text-ink"
            href="/#faq"
          >
            FAQ
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <Suspense fallback={<span className="h-8 w-8" aria-hidden="true" />}>
            <AuthControls />
          </Suspense>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
