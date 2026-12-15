"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth, useClerk, UserButton } from "@clerk/nextjs";

export function AppHeader() {
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  const clerk = useClerk();

  return (
    <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
        <Link
          href="/app"
          className="text-lg font-semibold tracking-tight text-ink no-underline"
        >
          Amet
        </Link>

        {isSignedIn ? (
          <nav className="flex items-center gap-4">
            <Link
              href="/app"
              className={`text-sm font-medium no-underline ${
                pathname === "/app"
                  ? "text-accent-strong"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              Meetings
            </Link>
            <Link
              href="/app/upload"
              className={`text-sm font-medium no-underline ${
                pathname === "/app/upload"
                  ? "text-accent-strong"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              Upload
            </Link>
            <UserButton />
          </nav>
        ) : (
          <div className="flex items-center gap-3">
            <button
              onClick={() => clerk.openSignIn()}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-ink-soft hover:text-ink transition-colors cursor-pointer"
            >
              Sign in
            </button>
            <button
              onClick={() => clerk.openSignUp()}
              className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-white hover:bg-accent-strong transition-colors cursor-pointer"
            >
              Get started
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
