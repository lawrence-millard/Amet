"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth, useClerk, UserButton } from "@clerk/nextjs";

import { ThemeToggle } from "@/components/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Menu,
  MenuLinkItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";

const NAV_ITEMS = [
  { href: "/app", label: "Meetings", active: (path: string) => path === "/app" || path.startsWith("/app/meetings/") },
  { href: "/app/upload", label: "New meeting", active: (path: string) => path === "/app/upload" },
  { href: "/app/settings", label: "Settings", active: (path: string) => path.startsWith("/app/settings") },
] as const;

export function AppHeader() {
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  const clerk = useClerk();

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/92 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-app items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/app"
            aria-label="Amet meetings"
            className="group inline-flex h-10 shrink-0 items-center gap-2.5 rounded-lg text-foreground no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary font-heading text-sm font-semibold text-primary-foreground shadow-xs transition-transform group-hover:-rotate-3">
              A
            </span>
            <span className="font-heading text-lg font-semibold tracking-[-0.02em]">Amet</span>
          </Link>
          <Badge variant="outline" size="sm" className="hidden rounded-full px-2 text-muted-foreground md:inline-flex">
            In development
          </Badge>
        </div>

        {isSignedIn ? (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <nav aria-label="App" className="hidden items-center gap-1 sm:flex">
              {NAV_ITEMS.map((item) => {
                const active = item.active(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex h-9 items-center rounded-lg px-3 text-ui-sm font-medium no-underline transition-colors ${
                      active
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="sm:hidden">
              <Menu>
                <MenuTrigger
                  aria-label="Open app navigation"
                  className="flex size-9 items-center justify-center rounded-lg border border-input bg-background text-foreground shadow-xs/5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="size-5">
                    <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </MenuTrigger>
                <MenuPopup align="end" className="w-52">
                  {NAV_ITEMS.map((item) => (
                    <MenuLinkItem key={item.href} href={item.href} className={item.active(pathname) ? "bg-accent font-medium" : undefined}>
                      {item.label}
                    </MenuLinkItem>
                  ))}
                  <MenuSeparator />
                  <MenuLinkItem href="/app/upload">Add a recording or transcript</MenuLinkItem>
                </MenuPopup>
              </Menu>
            </div>

            <div className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            <ThemeToggle />
            <UserButton
              appearance={{
                elements: {
                  userButtonBox: "flex items-center gap-2",
                  userButtonAvatarBox: "size-8 rounded-lg",
                },
              }}
            />
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" onClick={() => clerk.openSignIn()} className="max-sm:hidden">
              Sign in
            </Button>
            <Button size="lg" onClick={() => clerk.openSignUp()}>
              Get started
            </Button>
            <ThemeToggle />
          </div>
        )}
      </div>
    </header>
  );
}
