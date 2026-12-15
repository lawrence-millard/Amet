// ─── Clerk user helper — gets or creates a local user row ──────────────────

import { auth, currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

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

  const primaryEmail = clerkUser.primaryEmailAddress?.emailAddress ?? null;
  const name = [clerkUser.firstName, clerkUser.lastName]
    .filter(Boolean)
    .join(" ") || null;

  // Upsert the local user row keyed by Clerk ID
  let localUser = await db.query.users.findFirst({
    where: (u, { eq }) => eq(u.clerkId, clerkUser.id),
  });

  // If the local user was soft-deleted but Clerk identity still exists,
  // the account deletion may have failed at the identity layer.
  // Re-enable the local row so the user can sign in and retry.
  if (localUser?.deletedAt) {
    await db
      .update(schema.users)
      .set({ deletedAt: null })
      .where(eq(schema.users.id, localUser.id));
    localUser.deletedAt = null;
  }

  if (!localUser) {
    const [inserted] = await db
      .insert(schema.users)
      .values({
        clerkId: clerkUser.id,
        email: primaryEmail,
        name,
      })
      .returning({ id: schema.users.id });
    localUser = { ...inserted, clerkId: clerkUser.id, email: primaryEmail, name, createdAt: new Date(), deletedAt: null };
  } else {
    // Keep email and name in sync with Clerk
    if (localUser.email !== primaryEmail || localUser.name !== name) {
      await db
        .update(schema.users)
        .set({ email: primaryEmail, name })
        .where(eq(schema.users.id, localUser.id));
      localUser.email = primaryEmail;
      localUser.name = name;
    }
  }

  return {
    clerkId: clerkUser.id,
    email: primaryEmail,
    name,
    dbId: localUser.id,
  };
}
