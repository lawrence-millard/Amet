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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from "@/components/ui/card";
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
      <header>
        <p className="text-meta font-medium uppercase tracking-[0.14em] text-muted-foreground">Your workspace</p>
        <h1 className="mt-2 font-heading text-[2rem] font-semibold leading-none tracking-[-0.035em] text-foreground sm:text-[2.5rem]">Settings</h1>
        <p className="mt-3 text-ui leading-relaxed text-muted-foreground">Manage your account, session, and data.</p>
      </header>

      <div className="mt-7 space-y-5">
        <Card className="overflow-hidden rounded-2xl shadow-xs/5">
          <CardHeader className="border-b border-border bg-secondary/25">
            <div className="flex items-center gap-2">
              <CardTitle className="text-lg">Account</CardTitle>
              <Badge variant="outline" size="sm" className="rounded-full text-muted-foreground">Private</Badge>
            </div>
            <CardDescription>The identity linked to your meeting archive.</CardDescription>
          </CardHeader>
          <CardPanel className="p-0">
            <div className="flex items-center gap-4 px-5 py-5 sm:px-6">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary font-heading text-ui font-semibold text-foreground">{initials}</span>
              <div className="min-w-0">
                <p className="truncate text-ui font-semibold text-foreground">{displayName}</p>
                <p className="mt-1 break-all text-ui-sm text-muted-foreground">{email ?? "No email available"}</p>
              </div>
            </div>
            <div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <p className="text-ui-sm font-medium text-foreground">Sign out</p>
                <p className="mt-0.5 text-meta text-muted-foreground">End your session on this device.</p>
              </div>
              <Button variant="outline" onClick={handleSignOut} loading={signingOut} className="self-start sm:self-auto">Sign out</Button>
            </div>
          </CardPanel>
        </Card>

        <Card className="overflow-hidden rounded-2xl border-destructive/30 shadow-xs/5">
          <CardHeader className="border-b border-destructive/20 bg-destructive/4">
            <CardTitle className="text-lg text-destructive-foreground">Danger zone</CardTitle>
            <CardDescription className="text-destructive-foreground/80">Permanent actions that affect your entire account.</CardDescription>
          </CardHeader>
          <CardPanel className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-lg">
                <p className="text-ui font-semibold text-foreground">Delete account</p>
                <p className="mt-1.5 text-ui-sm leading-relaxed text-muted-foreground">
                  Permanently delete your account, all meetings, transcripts, summaries, action items, and uploaded audio. This cannot be undone.
                </p>
              </div>
              <Button variant="destructive-outline" onClick={() => setShowDeleteConfirm(true)} className="shrink-0 self-start sm:self-auto">Delete account</Button>
            </div>
          </CardPanel>
        </Card>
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
