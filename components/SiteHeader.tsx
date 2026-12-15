import Link from "next/link";

import { MobileNav } from "@/components/MobileNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WaitlistCtaLink } from "@/components/WaitlistCtaLink";

const signInClassName =
  "flex min-h-11 w-full items-center rounded-md px-3 py-2.5 text-ui font-medium text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground sm:inline-flex sm:h-9 sm:min-h-9 sm:w-auto sm:py-2";

const waitlistClassName =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2.5 text-ui font-medium text-primary-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-primary/90 active:translate-y-px sm:h-9 sm:min-h-9 sm:py-2";

function AuthLinks({ mobile = false }: { mobile?: boolean }) {
  return (
    <>
      <Link href="/sign-in" className={signInClassName}>
        Sign in
      </Link>
      <WaitlistCtaLink
        source={mobile ? "mobile-menu" : "header"}
        className={waitlistClassName}
      >
        Join the waitlist
      </WaitlistCtaLink>
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-app items-center justify-between gap-4 px-6 lg:px-10">
        <Link
          href="/"
          className="font-heading text-lead text-foreground no-underline"
          aria-label="Amet home"
        >
          Amet<span className="text-foreground">.</span>
        </Link>
        <nav aria-label="Site" className="hidden items-center gap-7 md:flex">
          <Link
            className="text-ui font-medium text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-foreground"
            href="/#how"
          >
            How it works
          </Link>
          <Link
            className="text-ui font-medium text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-foreground"
            href="/#features"
          >
            Features
          </Link>
          <Link
            className="text-ui font-medium text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-foreground"
            href="/#faq"
          >
            FAQ
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 sm:flex">
            <AuthLinks />
          </div>
          <ThemeToggle />
          <MobileNav>
            <AuthLinks mobile />
          </MobileNav>
        </div>
      </div>
    </header>
  );
}
