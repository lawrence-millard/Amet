"use client";

import { useId, useState } from "react";

type Status =
  | { state: "idle" }
  | { state: "submitting" }
  | { state: "success"; message: string }
  | { state: "error"; message: string };

export function WaitlistForm({ source = "landing-hero" }: { source?: string }) {
  const emailId = useId();
  const nameId = useId();
  const [status, setStatus] = useState<Status>({ state: "idle" });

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
      <div className="rounded-lg border border-accent/30 bg-white p-5">
        <p className="font-medium text-accent-strong" role="status">
          {status.message}
        </p>
        <p className="mt-1 text-sm text-ink-soft">
          No spam — one email when the first release is ready, that&apos;s it.
        </p>
      </div>
    );
  }

  const submitting = status.state === "submitting";

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-md" noValidate>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label
            htmlFor={emailId}
            className="mb-1 block text-sm font-medium text-ink"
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
            className="w-full rounded-md border border-line bg-white px-3.5 py-2.5 text-ink placeholder:text-ink-soft/60 focus:border-accent"
          />
        </div>
        <div className="sm:w-40">
          <label
            htmlFor={nameId}
            className="mb-1 block text-sm font-medium text-ink"
          >
            Name{" "}
            <span className="font-normal text-ink-soft">(optional)</span>
          </label>
          <input
            id={nameId}
            name="name"
            type="text"
            autoComplete="name"
            maxLength={100}
            placeholder="Alex"
            className="w-full rounded-md border border-line bg-white px-3.5 py-2.5 text-ink placeholder:text-ink-soft/60 focus:border-accent"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="mt-4 w-full rounded-md bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-strong disabled:opacity-70 sm:w-auto"
      >
        {submitting ? "Joining…" : "Join the waitlist"}
      </button>
      <p className="mt-3 text-sm text-ink-soft">
        One email when the first release is ready. No spam, and you can ask us
        to remove you at any time.
      </p>
      {status.state === "error" && (
        <p className="mt-1 text-sm text-[#a03a2f]" role="alert">
          {status.message}
        </p>
      )}
    </form>
  );
}
