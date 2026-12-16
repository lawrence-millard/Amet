"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth, UserButton } from "@clerk/nextjs";

import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Menu, MenuLinkItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";

const NAV_ITEMS = [
  { href: "/app", label: "Meetings", active: (path: string) => path === "/app" || path.startsWith("/app/meetings/") },
  { href: "/app/upload", label: "New meeting", active: (path: string) => path === "/app/upload" },
  { href: "/app/record", label: "Record tab", active: (path: string) => path === "/app/record" },
  { href: "/app/settings", label: "Settings", active: (path: string) => path.startsWith("/app/settings") },
] as const;

export function AppHeader() {
  const pathname = usePathname();
  const { isSignedIn } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-app items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-baseline gap-4">
          <Link href="/app" aria-label="Amet meetings" className="rounded-sm font-heading text-[1.65rem] leading-none tracking-[-0.04em] text-foreground no-underline">
            Amet<span className="text-success-foreground">.</span>
          </Link>
          <span className="hidden font-mono text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground md:inline">In development</span>
        </div>

        {isSignedIn ? (
          <div className="flex items-center gap-3 sm:gap-5">
            <nav aria-label="App" className="hidden items-center gap-6 sm:flex">
              {NAV_ITEMS.map((item) => {
                const active = item.active(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-sm py-2 text-ui-sm no-underline underline-offset-4 ${active ? "font-medium text-foreground underline" : "text-muted-foreground hover:text-foreground hover:underline"}`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="sm:hidden">
              <Menu>
                <MenuTrigger aria-label="Open app navigation" className="flex size-9 items-center justify-center rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="size-5"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                </MenuTrigger>
                <MenuPopup align="end" className="w-52">
                  {NAV_ITEMS.map((item) => (
                    <MenuLinkItem key={item.href} href={item.href} className={item.active(pathname) ? "bg-accent font-medium" : undefined}>{item.label}</MenuLinkItem>
                  ))}
                </MenuPopup>
              </Menu>
            </div>

            <ThemeToggle />
            <UserButton appearance={{ elements: { userButtonBox: "flex items-center gap-2", userButtonAvatarBox: "size-7 rounded-sm" } }} />
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button render={<Link href="/sign-in" />} variant="ghost" className="rounded-sm max-sm:hidden">Sign in</Button>
            <Button render={<Link href="/sign-up" />} size="lg" className="rounded-sm">Get started</Button>
            <ThemeToggle />
          </div>
        )}
      </div>
    </header>
  );
}
