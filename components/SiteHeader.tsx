import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";

function AuthControls() {
  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button className="inline-block rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-medium text-ink hover:bg-ink-soft hover:text-white transition-colors">
            Sign in
          </button>
        </SignInButton>
        <SignUpButton mode="modal">
          <button className="inline-block rounded-lg bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-ink/90 transition-colors">
            Sign up
          </button>
        </SignUpButton>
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
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
        <Link
          href="/"
          className="text-lg font-semibold tracking-tight text-ink"
          aria-label="Amet home"
        >
          Amet
        </Link>
        <nav aria-label="Main">
          <ul className="flex items-center gap-4 text-sm font-medium text-ink-soft sm:gap-6">
            <li className="hidden sm:block">
              <Link className="inline-block py-1.5 hover:text-ink" href="/#features">
                Features
              </Link>
            </li>
            <li className="hidden sm:block">
              <Link className="inline-block py-1.5 hover:text-ink" href="/#faq">
                FAQ
              </Link>
            </li>
            <li className="hidden sm:block">
              <Link className="inline-block py-1.5 hover:text-ink" href="/privacy">
                Privacy
              </Link>
            </li>
            <li className="hidden sm:block">
              <Link className="inline-block py-1.5 hover:text-ink" href="/terms">
                Terms
              </Link>
            </li>
            <li className="flex items-center gap-2">
              <Suspense
                fallback={
                  <div className="h-8 w-20 animate-pulse rounded-lg bg-line/50" />
                }
              >
                <AuthControls />
              </Suspense>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
