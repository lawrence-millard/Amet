import Link from "next/link";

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
            <li>
              <Link className="inline-block py-1.5 hover:text-ink" href="/#features">
                Features
              </Link>
            </li>
            <li>
              <Link className="inline-block py-1.5 hover:text-ink" href="/#faq">
                FAQ
              </Link>
            </li>
            <li>
              <Link className="inline-block py-1.5 hover:text-ink" href="/privacy">
                Privacy
              </Link>
            </li>
            <li>
              <Link className="inline-block py-1.5 hover:text-ink" href="/terms">
                Terms
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
