// ─── GET /api/me — current user profile
// ─── DELETE /api/me — delete account and all data ────────────────────────────

import { NextResponse } from "next/server";
import { eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { storage } from "@/lib/services";

export async function GET() {
  const { dbId, email, name, clerkId } = await requireUser();

  return NextResponse.json({
    id: dbId,
    clerkId,
    email,
    name,
  });
}

export async function DELETE() {
  const { dbId, clerkId } = await requireUser();

  // Find all meetings for the user
  const meetings = await db.query.meetings.findMany({
    where: (m, { eq, and }) =>
      and(eq(m.userId, dbId), isNull(m.deletedAt)),
  });

  // Delete audio from storage for each meeting
  for (const m of meetings) {
    if (m.audioR2Key) {
      try {
        await storage().delete(m.audioR2Key);
      } catch {
        // Non-fatal
      }
    }
  }

  // Soft-delete all meetings
  if (meetings.length > 0) {
    for (const m of meetings) {
      await db
        .update(schema.meetings)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.meetings.id, m.id));
    }
  }

  // Cancel all pending/running jobs for the user's meetings
  const meetingIds = meetings.map((m) => m.id);
  if (meetingIds.length > 0) {
    // Cancel jobs one meeting at a time
    for (const mid of meetingIds) {
      await db
        .update(schema.processingJobs)
        .set({
          status: "failed",
          lastError: "Account deleted",
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(schema.processingJobs.meetingId, mid));
    }
  }

  // Soft-delete the user
  await db
    .update(schema.users)
    .set({ deletedAt: new Date() })
    .where(eq(schema.users.id, dbId));

  // Delete the Clerk user. If the request fails (network error or non-2xx),
  // we still soft-delete locally but report the failure so the caller knows
  // identity deletion may need a retry.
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
    // No Clerk key — tests/dev mode; treat as successful
    clerkDeleted = true;
  }

  if (!clerkDeleted) {
    return NextResponse.json({
      ok: true,
      warning: "Local data deleted but identity deletion may need a retry. Contact support if this persists.",
    }, { status: 202 });
  }

  return NextResponse.json({ ok: true });
}
