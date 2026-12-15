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
    <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-app items-center justify-between px-4 sm:px-6 lg:px-10">
        <Link
          href="/app"
          className="inline-flex h-9 items-center rounded-md px-1 font-display text-body text-ink no-underline"
        >
          Amet<span className="text-accent">.</span>
        </Link>

        {isSignedIn ? (
          <nav aria-label="App" className="flex items-center gap-1 sm:gap-4">
            <Link
              href="/app"
              className={`inline-flex h-9 items-center rounded-md px-2 text-ui font-medium no-underline transition-colors duration-150 ease-out-soft ${
                pathname === "/app"
                  ? "text-accent-strong"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              Meetings
            </Link>
            <Link
              href="/app/upload"
              className={`inline-flex h-9 items-center rounded-md px-2 text-ui font-medium no-underline transition-colors duration-150 ease-out-soft ${
                pathname === "/app/upload"
                  ? "text-accent-strong"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              Upload
            </Link>
            <Link
              href="/app/settings"
              className={`inline-flex h-9 items-center rounded-md px-2 text-ui font-medium no-underline transition-colors duration-150 ease-out-soft ${
                pathname.startsWith("/app/settings")
                  ? "text-accent-strong"
                  : "text-ink-2 hover:text-ink"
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
              className="rounded-md px-3 py-2 text-ui font-medium text-ink-2 transition-colors duration-150 ease-out-soft hover:bg-surface-2 hover:text-ink cursor-pointer"
            >
              Sign in
            </button>
            <button
              onClick={() => clerk.openSignUp()}
              className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-ui font-medium text-accent-on transition-colors duration-150 ease-out-soft hover:bg-accent-strong cursor-pointer"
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
