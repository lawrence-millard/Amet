// ─── Clerk user helper — gets or creates a local user row ──────────────────

import { auth, currentUser } from "@clerk/nextjs/server";
import { syncLocalUser } from "@/lib/local-user";

export interface AuthedUser {
  clerkId: string;
  /** The primary email from Clerk. */
  email: string | null;
  name: string | null;
  /** Internal database user ID (UUID). */
  dbId: string;
}

/**
 * Return the authenticated Clerk user, creating or updating the local
 * `users` row if needed. Throws if no session exists.
 */
export async function requireUser(): Promise<AuthedUser> {
  await auth.protect();

  const clerkUser = await currentUser();
  if (!clerkUser) throw new Error("No Clerk user found");

  const email = clerkUser.primaryEmailAddress?.emailAddress ?? null;
  const name = [clerkUser.firstName, clerkUser.lastName]
    .filter(Boolean)
    .join(" ") || null;
  const localUser = await syncLocalUser({ clerkId: clerkUser.id, email, name });

  return {
    clerkId: clerkUser.id,
    email,
    name,
    dbId: localUser.id,
  };
}
