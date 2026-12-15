"use client";

import { useEffect, useId, useRef, useState } from "react";

import { trackLandingEvent } from "@/lib/track-landing-event";

type Status =
  | { state: "idle" }
  | { state: "submitting" }
  | { state: "success"; message: string }
  | { state: "error"; message: string };

const inputClass =
  "h-10 w-full rounded-md border border-input bg-card px-3.5 text-ui text-foreground transition-colors duration-150 ease-out-soft placeholder:text-muted-foreground/72 hover:border-ring/60 focus:border-ring focus:outline-none focus:ring-[3px] focus:ring-ring/24";

export function WaitlistForm({ source = "landing-hero" }: { source?: string }) {
  const emailId = useId();
  const nameId = useId();
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const trackedEngage = useRef(false);

  useEffect(() => {
    trackLandingEvent("waitlist_view", source);
  }, [source]);

  function trackEngage() {
    if (trackedEngage.current) return;
    trackedEngage.current = true;
    trackLandingEvent("waitlist_engage", source);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus({ state: "submitting" });

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.get("email"),
          ...(typeof data.get("name") === "string" &&
          (data.get("name") as string).trim().length > 0
            ? { name: data.get("name") }
            : {}),
          source,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        error?: string;
      } | null;

      if (response.ok && body?.ok && body.message) {
        setStatus({ state: "success", message: body.message });
        form.reset();
      } else {
        setStatus({
          state: "error",
          message:
            body?.error ?? "Something went wrong. Please try again shortly.",
        });
      }
    } catch {
      setStatus({
        state: "error",
        message: "Network error. Please check your connection and try again.",
      });
    }
  }

  if (status.state === "success") {
    return (
      <div
        className="w-full max-w-md rounded-lg border border-success/32 bg-success/10 p-5 text-left"
        role="status"
      >
        <p className="text-ui font-semibold text-success-foreground">{status.message}</p>
        <p className="mt-1 text-ui-sm text-success-foreground">
          No spam — one email when the first release is ready, that&apos;s it.
        </p>
      </div>
    );
  }

  const submitting = status.state === "submitting";

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-md" noValidate>
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="flex-1">
          <label
            htmlFor={emailId}
            className="block text-ui-sm font-medium text-foreground"
          >
            Email address
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="you@company.com"
            onFocus={trackEngage}
            onInput={trackEngage}
            className={`mt-2 ${inputClass}`}
          />
        </div>
        <div className="sm:w-44">
          <label
            htmlFor={nameId}
            className="block text-ui-sm font-medium text-foreground"
          >
            Name <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input
            id={nameId}
            name="name"
            type="text"
            autoComplete="name"
            maxLength={100}
            placeholder="Alex"
            onFocus={trackEngage}
            onInput={trackEngage}
            className={`mt-2 ${inputClass}`}
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="mt-4 inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-md bg-primary px-5 text-ui font-medium text-primary-foreground transition-colors duration-150 ease-out-soft hover:bg-primary/90 active:translate-y-px disabled:pointer-events-none disabled:opacity-50"
      >
        {submitting ? "Joining…" : "Join the waitlist"}
      </button>
      <p className="mt-3 text-meta text-muted-foreground">
        One email when the first release is ready. No spam, and you can ask us
        to remove you at any time.
      </p>
      {status.state === "error" && (
        <p className="mt-1.5 flex items-center gap-1.5 text-meta text-destructive-foreground" role="alert">
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="6" cy="6" r="5.25" stroke="currentColor" strokeWidth="1.25" />
            <path
              d="M6 3.4v3.1M6 8.3v.2"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
          {status.message}
        </p>
      )}
    </form>
  );
}
