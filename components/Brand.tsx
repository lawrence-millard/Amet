import Link from "next/link";

export function Brand({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2.5 rounded-md text-foreground no-underline ${className}`}
      aria-label="Amet home"
    >
      <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-card" aria-hidden="true">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 3.5h10M3 7h6M3 10.5h4" />
          <path d="M9.5 11.5l1.5 1.5 3-3" />
        </svg>
      </span>
      <span className="font-heading text-lead leading-none">Amet<span>.</span></span>
    </Link>
  );
}
