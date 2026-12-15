import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-app px-6 py-12 lg:px-10">
        <div className="flex flex-col justify-between gap-8 md:flex-row">
          <div className="max-w-xs">
            <p className="font-display text-lead text-ink">
              Amet<span className="text-accent">.</span>
            </p>
            <p className="mt-2 text-ui leading-relaxed text-ink-2">
              Turn conversations into searchable knowledge and actionable
              outcomes. In development.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-10 sm:gap-16">
            <div>
              <h3 className="text-ui-sm font-semibold text-ink">Product</h3>
              <ul className="mt-3 space-y-2.5">
                <li>
                  <Link
                    className="text-ui text-ink-2 no-underline transition-colors duration-150 ease-out-soft hover:text-ink"
                    href="/#how"
                  >
                    How it works
                  </Link>
                </li>
                <li>
                  <Link
                    className="text-ui text-ink-2 no-underline transition-colors duration-150 ease-out-soft hover:text-ink"
                    href="/#features"
                  >
                    Features
                  </Link>
                </li>
                <li>
                  <Link
                    className="text-ui text-ink-2 no-underline transition-colors duration-150 ease-out-soft hover:text-ink"
                    href="/#waitlist"
                  >
                    Waitlist
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="text-ui-sm font-semibold text-ink">Legal</h3>
              <ul className="mt-3 space-y-2.5">
                <li>
                  <Link
                    className="text-ui text-ink-2 no-underline transition-colors duration-150 ease-out-soft hover:text-ink"
                    href="/privacy"
                  >
                    Privacy
                  </Link>
                </li>
                <li>
                  <Link
                    className="text-ui text-ink-2 no-underline transition-colors duration-150 ease-out-soft hover:text-ink"
                    href="/terms"
                  >
                    Terms
                  </Link>
                </li>
              </ul>
            </div>
          </nav>
        </div>
        <div className="mt-10 flex flex-col justify-between gap-2 border-t border-line pt-6 text-meta text-ink-3 sm:flex-row">
          <p>© 2026 Amet. All rights reserved.</p>
          <p>First release, web only. Built carefully.</p>
        </div>
      </div>
    </footer>
  );
}
