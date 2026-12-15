import Link from "next/link";

import { Brand } from "@/components/Brand";
import { MobileNav } from "@/components/MobileNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WaitlistCtaLink } from "@/components/WaitlistCtaLink";

const signInClassName =
  "flex min-h-11 w-full items-center rounded-full px-3 py-2.5 text-ui font-medium text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground sm:inline-flex sm:h-9 sm:min-h-9 sm:w-auto sm:px-4 sm:py-2";

const waitlistClassName =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-primary px-4 py-2.5 text-ui font-medium text-primary-foreground no-underline shadow-card transition-colors duration-150 ease-out-soft hover:bg-primary/90 active:translate-y-px sm:h-9 sm:min-h-9 sm:px-5 sm:py-2";

function AuthLinks({ mobile = false }: { mobile?: boolean }) {
  return (
    <>
      <Link href="/sign-in" className={signInClassName}>
        Sign in
      </Link>
      <WaitlistCtaLink source={mobile ? "mobile-menu" : "header"} className={waitlistClassName}>
        Join the waitlist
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
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[4.5rem] max-w-app items-center justify-between gap-4 px-5 sm:px-6 lg:px-10">
        <Brand />
        <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              className="rounded-full px-3.5 py-2 text-ui font-medium text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground"
              href={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center gap-1 sm:flex">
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
