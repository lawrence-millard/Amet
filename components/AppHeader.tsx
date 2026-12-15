"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth, useClerk, UserButton } from "@clerk/nextjs";

import { ThemeToggle } from "@/components/ThemeToggle";

export function AppHeader() {
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  const clerk = useClerk();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-app items-center justify-between px-4 sm:px-6 lg:px-10">
        <Link
          href="/app"
          className="inline-flex h-9 items-center rounded-md px-1 font-heading text-body text-foreground no-underline"
        >
          Amet<span className="text-foreground">.</span>
        </Link>

        {isSignedIn ? (
          <nav aria-label="App" className="flex items-center gap-1 sm:gap-4">
            <Link
              href="/app"
              className={`inline-flex h-9 items-center rounded-md px-2 text-ui font-medium no-underline transition-colors duration-150 ease-out-soft ${
                pathname === "/app"
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Meetings
            </Link>
            <Link
              href="/app/upload"
              className={`inline-flex h-9 items-center rounded-md px-2 text-ui font-medium no-underline transition-colors duration-150 ease-out-soft ${
                pathname === "/app/upload"
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Upload
            </Link>
            <Link
              href="/app/settings"
              className={`inline-flex h-9 items-center rounded-md px-2 text-ui font-medium no-underline transition-colors duration-150 ease-out-soft ${
                pathname.startsWith("/app/settings")
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Settings
            </Link>
            <UserButton
              appearance={{
                elements: {
                  userButtonBox: "flex items-center gap-2",
                },
              }}
            />
            <ThemeToggle />
          </nav>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={() => clerk.openSignIn()}
              className="rounded-md px-3 py-2 text-ui font-medium text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground cursor-pointer"
            >
              Sign in
            </button>
            <button
              onClick={() => clerk.openSignUp()}
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-ui font-medium text-primary-foreground transition-colors duration-150 ease-out-soft hover:bg-primary/90 cursor-pointer"
            >
              Get started
            </button>
            <ThemeToggle />
          </div>
        )}
      </div>
    </header>
  );
}
