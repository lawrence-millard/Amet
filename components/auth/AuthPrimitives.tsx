"use client";

import Link from "next/link";
import type { InputHTMLAttributes, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export const OAUTH_PROVIDERS = [
  { strategy: "oauth_apple", label: "Apple" },
  { strategy: "oauth_google", label: "Google" },
  { strategy: "oauth_microsoft", label: "Microsoft" },
] as const;

export type AmetOAuthStrategy = (typeof OAUTH_PROVIDERS)[number]["strategy"];

export function AuthHeading({ index, title, description }: { index: string; title: string; description: string }) {
  return (
    <header className="border-b border-foreground pb-6">
      <p className="font-mono text-meta uppercase tracking-[0.14em] text-muted-foreground">{index}</p>
      <h1 className="mt-5 font-heading text-[clamp(2.75rem,6vw,4rem)] leading-[0.98] tracking-[-0.045em] text-foreground">{title}</h1>
      <p className="mt-5 max-w-md text-body leading-relaxed text-muted-foreground">{description}</p>
    </header>
  );
}

interface AuthFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
}

export function AuthField({ label, hint, className, ...props }: AuthFieldProps) {
  return (
    <label className="block border-b border-input py-3 transition-colors focus-within:border-foreground">
      <span className="flex items-baseline justify-between gap-3 font-mono text-meta uppercase tracking-[0.1em] text-muted-foreground">
        <span>{label}</span>
        {hint && <span className="normal-case tracking-normal">{hint}</span>}
      </span>
      <input
        {...props}
        aria-label={props["aria-label"] ?? label}
        className={`mt-1.5 w-full border-0 bg-transparent p-0 text-body text-foreground outline-none placeholder:text-muted-foreground/70 disabled:opacity-60 ${className ?? ""}`}
      />
    </label>
  );
}

export function AuthSubmit({ children, loading }: { children: ReactNode; loading: boolean }) {
  return (
    <Button type="submit" size="xl" loading={loading} className="w-full rounded-sm">
      {children}
    </Button>
  );
}

export function AuthError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="border-l-2 border-destructive pl-3 text-ui leading-relaxed text-destructive-foreground">
      {children}
    </p>
  );
}

export function AuthInfo({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="border-l-2 border-success pl-3 text-ui leading-relaxed text-muted-foreground">
      {children}
    </p>
  );
}

export function OAuthButtons({ disabled, pending, onSelect }: {
  disabled: boolean;
  pending: AmetOAuthStrategy | null;
  onSelect: (strategy: AmetOAuthStrategy) => void;
}) {
  return (
    <section aria-label="Connected account sign-in" className="mt-8">
      <p className="font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">Or / connected account</p>
      <div className="mt-3 grid grid-cols-3 border-y border-border">
        {OAUTH_PROVIDERS.map((provider, index) => (
          <button
            key={provider.strategy}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(provider.strategy)}
            className={`flex min-h-12 items-center justify-between gap-1 px-2 text-ui-sm text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-50 sm:px-3 ${index > 0 ? "border-l border-border" : ""}`}
          >
            <span>{pending === provider.strategy ? "Opening…" : provider.label}</span>
            <span aria-hidden="true">↗</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function AuthTextButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-sm text-left text-ui text-muted-foreground underline decoration-border underline-offset-4 outline-none transition-colors hover:text-foreground hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
    >
      {children}
    </button>
  );
}

export function AuthSwitch({ prompt, href, label }: { prompt: string; href: string; label: string }) {
  return (
    <p className="mt-8 border-t border-border pt-5 text-ui text-muted-foreground">
      {prompt}{" "}
      <Link href={href} className="rounded-sm font-medium text-foreground underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring">
        {label}
      </Link>
    </p>
  );
}

export function AuthLoading({ label = "Loading account access" }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-40 items-center gap-3 border-b border-border text-ui text-muted-foreground">
      <Spinner />{label}…
    </div>
  );
}

export function authErrorMessage(error: unknown, fallback: string) {
  if (!error || typeof error !== "object") return fallback;
  const candidate = error as {
    status?: number;
    errors?: Array<{ code?: string; longMessage?: string; message?: string }>;
  };
  const first = candidate.errors?.[0];
  const code = first?.code ?? "";
  if (candidate.status === 429 || code.includes("rate") || code.includes("too_many")) {
    return "Too many attempts. Wait a little before trying again.";
  }
  if (code === "form_identifier_not_found") {
    return "We couldn’t find an account with that email. Check the address or create an account.";
  }
  if (code === "form_password_incorrect") {
    return "That password doesn’t match this account. Try again or reset your password.";
  }
  if (code === "form_code_incorrect" || code === "form_code_expired") {
    return "That code is incorrect or has expired. Check the six digits and try again.";
  }
  if (code === "form_identifier_exists") {
    return "An account already uses that email. Sign in instead.";
  }
  return first?.longMessage ?? first?.message ?? fallback;
}
