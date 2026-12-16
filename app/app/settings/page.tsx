// ─── Settings — account management, delete account ──────────────────────────

"use client";

import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";

import { AppState } from "@/components/AppState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const [signingOut, setSigningOut] = useState(false);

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

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut({ redirectUrl: "/" });
    } finally {
      setSigningOut(false);
    }
  };

  if (!isLoaded) {
    return <StateFrame><AppState variant="loading" title="Loading your settings" description="Getting your account details ready." /></StateFrame>;
  }

  if (!isSignedIn) {
    return (
      <StateFrame>
        <AppState title="Sign in to view settings" description="Account settings are available after you sign in.">
          <Button render={<Link href="/sign-in" />} size="lg">Sign in</Button>
        </AppState>
      </StateFrame>
    );
  }

  const email = user?.primaryEmailAddress?.emailAddress;
  const displayName = user?.fullName || email?.split("@")[0] || "Your account";
  const initials = displayName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
      <header className="border-b border-border pb-7">
        <h1 className="font-heading text-[3rem] leading-none tracking-[-0.045em] text-foreground sm:text-[3.5rem]">Settings</h1>
        <p className="mt-4 text-ui leading-relaxed text-muted-foreground">Manage your account, session, and data.</p>
      </header>

      <div>
        <section className="py-7" aria-labelledby="account-heading">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 id="account-heading" className="font-heading text-h2 tracking-[-0.025em] text-foreground">Account</h2>
              <p className="mt-1 text-ui-sm text-muted-foreground">The identity linked to your meeting archive.</p>
            </div>
            <span className="font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">Private</span>
          </div>
          <div className="mt-5 flex items-center gap-5 border-y border-border py-5">
            <span className="font-heading text-h1 tracking-[-0.04em] text-muted-foreground" aria-hidden="true">{initials}</span>
            <div className="min-w-0">
              <p className="truncate text-ui font-semibold text-foreground">{displayName}</p>
              <p className="mt-1 break-all text-ui-sm text-muted-foreground">{email ?? "No email available"}</p>
            </div>
          </div>
          <div className="flex flex-col gap-3 border-b border-border py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-ui-sm font-medium text-foreground">Sign out</p>
              <p className="mt-0.5 text-meta text-muted-foreground">End your session on this device.</p>
            </div>
            <Button variant="outline" onClick={handleSignOut} loading={signingOut} className="self-start rounded-sm sm:self-auto">Sign out</Button>
          </div>
        </section>

        <section className="mt-8 border-y border-border py-6" aria-labelledby="summary-settings-heading">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="summary-settings-heading" className="font-heading text-h2 tracking-[-0.025em] text-foreground">Summary templates</h2>
              <p className="mt-1 max-w-lg text-ui-sm leading-relaxed text-muted-foreground">Save ordered heading outlines to reuse when you generate meeting summaries.</p>
            </div>
            <Button render={<Link href="/app/settings/summary" />} variant="outline" className="shrink-0 self-start rounded-sm sm:self-auto">Manage templates</Button>
          </div>
        </section>

        <section className="mt-8 border-y border-destructive/30 py-6" aria-labelledby="danger-heading">
          <h2 id="danger-heading" className="font-heading text-h2 tracking-[-0.025em] text-destructive-foreground">Danger zone</h2>
          <p className="mt-1 text-ui-sm text-destructive-foreground/80">Permanent actions that affect your entire account.</p>
          <div className="mt-5 flex flex-col gap-4 border-t border-destructive/20 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-lg">
              <p className="text-ui font-semibold text-foreground">Delete account</p>
              <p className="mt-1.5 text-ui-sm leading-relaxed text-muted-foreground">Permanently delete your account, all meetings, private notes, transcripts, summaries, action items, summary templates, and uploaded audio. This cannot be undone.</p>
            </div>
            <Button variant="destructive-outline" onClick={() => setShowDeleteConfirm(true)} className="shrink-0 self-start rounded-sm sm:self-auto">Delete account</Button>
          </div>
        </section>
      </div>

      <AlertDialog open={showDeleteConfirm} onOpenChange={(open) => { if (!deleting) setShowDeleteConfirm(open); }}>
        <AlertDialogPopup bottomStickOnMobile={false} className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">
              This permanently deletes every meeting and its source audio, transcript, summary, and action items. There is no way to recover them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="px-6 pb-6 text-left">
            <label htmlFor="delete-confirmation" className="block text-ui-sm font-medium text-foreground">
              Type <code className="rounded-md bg-secondary px-1.5 py-1 font-mono text-meta">delete my account</code> to confirm
            </label>
            <Input
              id="delete-confirmation"
              type="text"
              value={deleteText}
              onChange={(e) => setDeleteText(e.target.value)}
              placeholder="delete my account"
              autoComplete="off"
              disabled={deleting}
              className="mt-3 h-11 sm:h-10"
              size="lg"
            />
            {deleteError && (
              <Alert variant="error" className="mt-3"><AlertDescription className="text-destructive-foreground">{deleteError}</AlertDescription></Alert>
            )}
          </div>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => { setShowDeleteConfirm(false); setDeleteText(""); setDeleteError(null); }} disabled={deleting}>Cancel</Button>
            <Button variant="destructive" onClick={handleDeleteAccount} loading={deleting} disabled={deleteText !== "delete my account"}>
              {deleting ? "Deleting…" : "Delete my account"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  );
}

function StateFrame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">{children}</div>;
}
