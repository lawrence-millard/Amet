// ─── Settings — account management, delete account ──────────────────────────

"use client";

import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";

import { AppState } from "@/components/AppState";
import { completeAccountDeletion } from "./deletion";

export default function SettingsPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const router = useRouter();

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteAccount = async () => {
    if (deleteText !== "delete my account") return;

    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch("/api/me", { method: "DELETE" });
      if (res.ok) {
        await completeAccountDeletion(signOut, () => router.push("/"));
      } else {
        const json = await res.json();
        setDeleteError(json.error ?? "Failed to delete account.");
      }
    } catch {
      setDeleteError("Network error. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  if (!isLoaded) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-10 sm:py-12">
        <AppState
          variant="loading"
          title="Loading your settings"
          description="Getting your account details ready."
        />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-10 sm:py-12">
        <AppState
          title="Sign in to view settings"
          description="Account settings are available after you sign in."
        >
          <Link
            href="/sign-in"
            className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-ui font-medium text-primary-foreground no-underline transition-colors hover:bg-primary/90"
          >
            Sign in
          </Link>
        </AppState>
      </div>
    );
  }

  const email = user?.primaryEmailAddress?.emailAddress;

  return (
    <div className="mx-auto max-w-2xl px-6 py-10 sm:py-12">
      <h1 className="text-h1 font-semibold tracking-tight text-foreground">
        Settings
      </h1>

      {/* Account info */}
      <section className="mt-8">
        <h2 className="text-h3 font-semibold text-foreground">Account</h2>
        <div className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card shadow-card">
          <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <span className="text-ui text-muted-foreground">Email</span>
            <span className="min-w-0 break-all text-ui font-medium text-foreground sm:text-right">{email ?? "—"}</span>
          </div>
        </div>
      </section>

      {/* Danger zone */}
      <section className="mt-10">
        <h2 className="text-h3 font-semibold text-destructive-foreground">Danger zone</h2>
        <div className="mt-4 rounded-lg border border-destructive/32 bg-destructive/8 px-5 py-4">
          <p className="text-ui font-semibold text-destructive-foreground">Delete account</p>
          <p className="mt-1 text-ui-sm leading-relaxed text-destructive-foreground">
            This permanently deletes your account, all meetings, transcripts,
            summaries, action items, and uploaded audio. This cannot be undone.
          </p>

          {!showDeleteConfirm ? (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="mt-4 inline-flex h-9 items-center rounded-md border border-destructive/32 bg-card px-4 text-ui font-medium text-destructive-foreground transition-colors duration-150 ease-out-soft hover:bg-destructive/8 cursor-pointer"
            >
              Delete account
            </button>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="text-ui-sm font-medium text-destructive-foreground">
                Type <code className="rounded bg-destructive/12 px-1.5 py-0.5 text-meta">delete my account</code> to confirm:
              </p>
              <input
                type="text"
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                placeholder="delete my account"
                className="h-10 w-full max-w-xs rounded-md border border-destructive/32 bg-card px-3 text-ui text-foreground placeholder:text-muted-foreground/72 transition-colors duration-150 ease-out-soft hover:border-destructive/50 focus:border-destructive focus:outline-none focus:ring-[3px] focus:ring-destructive/16"
                disabled={deleting}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeleteText("");
                    setDeleteError(null);
                  }}
                  disabled={deleting}
                  className="inline-flex h-9 items-center rounded-md border border-input bg-card px-4 text-ui font-medium text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={deleting || deleteText !== "delete my account"}
                  className="inline-flex h-9 items-center rounded-md bg-destructive px-4 text-ui font-medium text-white transition-colors duration-150 ease-out-soft hover:bg-destructive/90 cursor-pointer disabled:pointer-events-none disabled:opacity-50"
                >
                  {deleting ? "Deleting…" : "Delete my account"}
                </button>
              </div>
              {deleteError && (
                <p className="text-ui-sm text-destructive-foreground">{deleteError}</p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
