import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto max-w-app px-6 py-12 lg:px-10">
        <div className="flex flex-col justify-between gap-8 md:flex-row">
          <div className="max-w-xs">
            <p className="font-heading text-lead text-foreground">
              Amet<span className="text-foreground">.</span>
            </p>
            <p className="mt-2 text-ui leading-relaxed text-muted-foreground">
              Turn conversations into searchable knowledge and actionable
              outcomes. In development.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-10 sm:gap-16">
            <div>
              <h3 className="text-ui-sm font-semibold text-foreground">Product</h3>
              <ul className="mt-3 space-y-2.5">
                <li>
                  <Link
                    className="text-ui text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-foreground"
                    href="/#how"
                  >
                    How it works
                  </Link>
                </li>
                <li>
                  <Link
                    className="text-ui text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-foreground"
                    href="/#features"
                  >
                    Features
                  </Link>
                </li>
                <li>
                  <Link
                    className="text-ui text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-foreground"
                    href="/#waitlist"
                  >
                    Waitlist
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="text-ui-sm font-semibold text-foreground">Legal</h3>
              <ul className="mt-3 space-y-2.5">
                <li>
                  <Link
                    className="text-ui text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-foreground"
                    href="/privacy"
                  >
                    Privacy
                  </Link>
                </li>
                <li>
                  <Link
                    className="text-ui text-muted-foreground no-underline transition-colors duration-150 ease-out-soft hover:text-foreground"
                    href="/terms"
                  >
                    Terms
                  </Link>
                </li>
              </ul>
            </div>
          </nav>
        </div>
        <div className="mt-10 flex flex-col justify-between gap-2 border-t border-border pt-6 text-meta text-muted-foreground sm:flex-row">
          <p>© 2026 Amet. All rights reserved.</p>
          <p>First release, web only. Built carefully.</p>
        </div>
      </div>
    </footer>
  );
}
