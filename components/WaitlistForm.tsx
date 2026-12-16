"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trackLandingEvent } from "@/lib/track-landing-event";

type Status =
  | { state: "idle" }
  | { state: "submitting" }
  | { state: "success"; message: string }
  | { state: "error"; message: string };

export function WaitlistForm({ source = "landing-hero" }: { source?: string }) {
  const emailId = useId();
  const nameId = useId();
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const trackedEngage = useRef(false);
  const successMessage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    trackLandingEvent("waitlist_view", source);
  }, [source]);

  useEffect(() => {
    if (status.state === "success") successMessage.current?.focus();
  }, [status.state]);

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
      <Alert ref={successMessage} variant="success" role="status" tabIndex={-1} className="w-full px-4 py-4">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.25" />
          <path d="M5 8l2 2 4-4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <AlertTitle className="text-ui text-success-foreground">{status.message}</AlertTitle>
        <AlertDescription className="text-ui-sm text-success-foreground">
          No spam — one email when the first release is ready, that&apos;s it.
        </AlertDescription>
      </Alert>
    );
  }

  const submitting = status.state === "submitting";

  return (
    <form onSubmit={handleSubmit} className="w-full" noValidate>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <div>
          <label htmlFor={emailId} className="block text-ui-sm font-medium text-foreground">
            Email address
          </label>
          <Input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="you@company.com"
            onFocus={trackEngage}
            onInput={trackEngage}
            className="mt-2 rounded-none border-0 border-b bg-transparent shadow-none before:hidden dark:bg-transparent [&_input]:h-10 [&_input]:px-0 [&_input]:sm:h-10"
          />
        </div>
        <div>
          <label htmlFor={nameId} className="block text-ui-sm font-medium text-foreground">
            Name <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input
            id={nameId}
            name="name"
            type="text"
            autoComplete="name"
            maxLength={100}
            placeholder="Alex"
            onFocus={trackEngage}
            onInput={trackEngage}
            className="mt-2 rounded-none border-0 border-b bg-transparent shadow-none before:hidden dark:bg-transparent [&_input]:h-10 [&_input]:px-0 [&_input]:sm:h-10"
          />
        </div>
      </div>
      <Button
        type="submit"
        loading={submitting}
        size="xl"
        className="mt-5 h-11 w-full rounded-sm sm:h-11"
      >
        {submitting ? "Joining…" : "Join the waitlist"}
      </Button>
      <p className="mt-3 text-meta leading-relaxed text-muted-foreground">
        One email when the first release is ready. No spam, and you can ask us
        to remove you at any time.
      </p>
      {status.state === "error" && (
        <Alert variant="error" className="mt-3 px-3 py-2.5">
          <svg width="14" height="14" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <circle cx="6" cy="6" r="5.25" stroke="currentColor" strokeWidth="1.25" />
            <path d="M6 3.4v3.1M6 8.3v.2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          </svg>
          <AlertTitle className="text-meta font-normal text-destructive-foreground">
            {status.message}
          </AlertTitle>
        </Alert>
      )}
    </form>
  );
}
