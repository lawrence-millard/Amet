// ─── GET /api/me — current user profile
// ─── DELETE /api/me — permanently delete account and all data ────────────────

import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { storage } from "@/lib/services";

export async function GET() {
  const { dbId, email, name, clerkId } = await requireUser();

  const user = await db.query.users.findFirst({
    where: (u, { eq }) => eq(u.id, dbId),
  });
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "User not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    id: dbId,
    clerkId,
    email,
    name,
  });
}

export async function DELETE() {
  const { dbId, clerkId } = await requireUser();

  // The flow is idempotent: every step tolerates partial completion.

  // 1. Find ALL meetings for this user (including previously soft-deleted ones)
  const allMeetings = await db.query.meetings.findMany({
    where: (m, { eq }) => eq(m.userId, dbId),
  });

  const meetingIds = allMeetings.map((m) => m.id);

  // 2. Cancel every running or pending job for the user's meetings.
  //    This prevents workers from inserting new child rows while we purge.
  if (meetingIds.length > 0) {
    for (const mid of meetingIds) {
      await db
        .update(schema.processingJobs)
        .set({
          status: "cancelled",
          lastError: "Account deleted",
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(schema.processingJobs.meetingId, mid));
    }
  }

  // 3. Delete all storage objects. Track failures so we can report orphaned
  //    keys rather than silently losing them.
  const orphanedKeys: string[] = [];
  for (const m of allMeetings) {
    if (m.audioR2Key) {
      try {
        await storage().delete(m.audioR2Key);
      } catch {
        // Object may already be gone, or the storage backend is unreachable.
        // Record the key so the caller knows it may still exist.
        orphanedKeys.push(m.audioR2Key);
      }
    }
  }

  // 4. Purge all child rows for all user meetings
  if (meetingIds.length > 0) {
    for (const mid of meetingIds) {
      await db.delete(schema.qaEntries).where(eq(schema.qaEntries.meetingId, mid));
      await db.delete(schema.actionItems).where(eq(schema.actionItems.meetingId, mid));
      await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, mid));
      await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, mid));
      await db.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, mid));
    }
  }

  // 5. Delete all meetings
  if (meetingIds.length > 0) {
    for (const mid of meetingIds) {
      await db.delete(schema.meetings).where(eq(schema.meetings.id, mid));
    }
  }

  // 6. Delete the user row
  await db.delete(schema.users).where(eq(schema.users.id, dbId));

  // 7. Delete the Clerk user
  let clerkDeleted = false;
  if (process.env.CLERK_SECRET_KEY) {
    try {
      const clerkRes = await fetch(`https://api.clerk.com/v1/users/${clerkId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
        },
      });
      if (clerkRes.ok || clerkRes.status === 404) {
        clerkDeleted = true;
      } else {
        console.error(`[delete-account] Clerk delete failed: ${clerkRes.status} ${await clerkRes.text().catch(() => "")}`);
      }
    } catch (err) {
      console.error(`[delete-account] Clerk delete network error: ${err instanceof Error ? err.message : String(err)}`);
    }
  } else {
    clerkDeleted = true;
  }

  const warnings: string[] = [];
  if (!clerkDeleted) {
    warnings.push("Identity deletion may need a retry. Contact support if this persists.");
  }
  if (orphanedKeys.length > 0) {
    warnings.push(`${orphanedKeys.length} recording(s) could not be confirmed deleted from storage. Their keys have been logged.`);
    console.error(`[delete-account] Orphaned storage keys for user ${dbId}:`, orphanedKeys);
  }

  if (warnings.length > 0) {
    return NextResponse.json({
      ok: true,
      warning: warnings.join(" "),
    }, { status: 202 });
  }

  return NextResponse.json({ ok: true });
}
