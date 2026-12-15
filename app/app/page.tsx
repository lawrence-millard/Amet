import { auth, currentUser } from "@clerk/nextjs/server";
import { Suspense } from "react";

async function AppContent() {
  await auth.protect();

  const user = await currentUser();

  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">
        Welcome to Amet
      </h1>
      <p className="mt-4 text-ink-soft">
        Signed in as{" "}
        <span className="font-medium text-ink">
          {user?.primaryEmailAddress?.emailAddress ?? "unknown"}
        </span>
      </p>
      <p className="mt-2 text-sm text-ink-soft">
        The full application is coming soon. This is the Phase 2A entry point.
      </p>
    </div>
  );
}

export default function AppPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-6 py-16">Loading…</div>}>
      <AppContent />
    </Suspense>
  );
}
