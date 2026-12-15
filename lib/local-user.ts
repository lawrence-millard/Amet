import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export interface ClerkProfile {
  clerkId: string;
  email: string | null;
  name: string | null;
}

/** Get or create the local row for an authenticated Clerk identity. */
export async function syncLocalUser({ clerkId, email, name }: ClerkProfile) {
  let localUser = await db.query.users.findFirst({
    where: (u, { eq }) => eq(u.clerkId, clerkId),
  });

  if (!localUser) {
    const [inserted] = await db
      .insert(schema.users)
      .values({ clerkId, email, name })
      .onConflictDoNothing({ target: schema.users.clerkId })
      .returning();

    localUser = inserted ?? await db.query.users.findFirst({
      where: (u, { eq }) => eq(u.clerkId, clerkId),
    });
  }

  if (!localUser) {
    throw new Error("Clerk user has no local row");
  }

  // If the local user was soft-deleted but Clerk identity still exists,
  // the account deletion may have failed at the identity layer.
  // Re-enable the local row so the user can sign in and retry.
  if (localUser.deletedAt) {
    await db
      .update(schema.users)
      .set({ deletedAt: null })
      .where(eq(schema.users.id, localUser.id));
    localUser.deletedAt = null;
  }

  if (localUser.email !== email || localUser.name !== name) {
    await db
      .update(schema.users)
      .set({ email, name })
      .where(eq(schema.users.id, localUser.id));
    localUser.email = email;
    localUser.name = name;
  }

  return localUser;
}
