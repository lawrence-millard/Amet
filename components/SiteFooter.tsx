import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-ink text-[#d8d5cc]">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10 text-sm sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-sm">
          <p className="text-base font-semibold text-white">Amet</p>
          <p className="mt-2 leading-relaxed">
            Amet is in development and not yet available. This page describes
            what the first release is being built to do.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex gap-4 font-medium sm:gap-6">
            <li>
              <Link
                className="inline-block py-1.5 underline decoration-white/30 underline-offset-2 hover:text-white"
                href="/#features"
              >
                Features
              </Link>
            </li>
            <li>
              <Link
                className="inline-block py-1.5 underline decoration-white/30 underline-offset-2 hover:text-white"
                href="/#faq"
              >
                FAQ
              </Link>
            </li>
            <li>
              <Link
                className="inline-block py-1.5 underline decoration-white/30 underline-offset-2 hover:text-white"
                href="/privacy"
              >
                Privacy
              </Link>
            </li>
            <li>
              <Link
                className="inline-block py-1.5 underline decoration-white/30 underline-offset-2 hover:text-white"
                href="/terms"
              >
                Terms
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="mx-auto max-w-5xl px-6 pb-8 text-xs text-[#b5b2a8]">
        © 2026 Amet. All rights reserved.
      </div>
    </footer>
  );
}
