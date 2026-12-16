import Link from "next/link";

export function Brand({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex items-baseline rounded-sm text-foreground no-underline ${className}`}
      aria-label="Amet home"
    >
      <span className="font-heading text-[1.65rem] leading-none tracking-[-0.04em]">Amet<span className="text-success-foreground">.</span></span>
    </Link>
  );
}
