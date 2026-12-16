import Link from "next/link";

import { Brand } from "@/components/Brand";
import { MobileNav } from "@/components/MobileNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WaitlistCtaLink } from "@/components/WaitlistCtaLink";

const signInClassName =
  "flex min-h-11 w-full items-center border-b border-border py-3 text-ui font-medium text-muted-foreground no-underline transition-colors hover:text-foreground sm:inline-flex sm:min-h-9 sm:w-auto sm:border-b-0 sm:py-2";

const waitlistClassName =
  "inline-flex min-h-11 items-center gap-2 border-b border-foreground py-3 text-ui font-medium text-foreground no-underline transition-colors hover:text-muted-foreground sm:min-h-9 sm:py-2";

function Arrow() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M2 10L10 2M10 2H4M10 2V8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AuthLinks({ mobile = false }: { mobile?: boolean }) {
  return (
    <>
      <Link href="/sign-in" className={signInClassName}>Sign in</Link>
      <WaitlistCtaLink source={mobile ? "mobile-menu" : "header"} className={waitlistClassName}>
        Join the waitlist <Arrow />
      </WaitlistCtaLink>
    </>
  );
}

const links = [
  { href: "/#how", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-app items-center justify-between gap-4 px-5 sm:px-6 lg:px-10">
        <Brand />
        <nav aria-label="Site" className="hidden items-center gap-7 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              className="rounded-sm py-2 text-ui-sm text-muted-foreground no-underline underline-offset-4 transition-colors hover:text-foreground hover:underline"
              href={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-5">
          <div className="hidden items-center gap-5 sm:flex"><AuthLinks /></div>
          <ThemeToggle />
          <MobileNav><AuthLinks mobile /></MobileNav>
        </div>
      </div>
    </header>
  );
}
