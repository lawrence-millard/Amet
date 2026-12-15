import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";

import { MobileNav } from "@/components/MobileNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WaitlistCtaLink } from "@/components/WaitlistCtaLink";

function AuthControls({ mobile = false }: { mobile?: boolean }) {
  return (
    <>
      <Show when="signed-out">
        {mobile ? (
          <Link
            href="/sign-in"
            className="flex min-h-11 w-full items-center rounded-md px-3 py-2.5 text-ui font-medium text-ink-2 no-underline transition-colors duration-150 ease-out-soft hover:bg-surface-2 hover:text-ink"
          >
            Sign in
          </Link>
        ) : (
          <SignInButton mode="modal">
            <button className="inline-flex h-9 cursor-pointer items-center rounded-md px-3 py-2 text-ui font-medium text-ink-2 transition-colors duration-150 ease-out-soft hover:bg-surface-2 hover:text-ink">
              Sign in
            </button>
          </SignInButton>
        )}
        <WaitlistCtaLink
          source={mobile ? "mobile-menu" : "header"}
          className={
            mobile
              ? "inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-4 py-2.5 text-ui font-medium text-accent-on no-underline transition-colors duration-150 ease-out-soft hover:bg-accent-strong active:translate-y-px"
              : "inline-flex h-9 items-center rounded-md bg-accent px-4 text-ui font-medium text-accent-on no-underline transition-colors duration-150 ease-out-soft hover:bg-accent-strong active:translate-y-px"
          }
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
          <div className="hidden items-center gap-2 sm:flex">
            <Suspense fallback={<span className="h-8 w-8" aria-hidden="true" />}>
              <AuthControls />
            </Suspense>
          </div>
          <ThemeToggle />
          <MobileNav>
            <Suspense fallback={<span className="block h-11" aria-hidden="true" />}>
              <AuthControls mobile />
            </Suspense>
          </MobileNav>
        </div>
      </div>
    </header>
  );
}
