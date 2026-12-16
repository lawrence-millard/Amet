// ─── GET /api/me — current user profile
// ─── DELETE /api/me — permanently delete account and all data ────────────────

import { NextResponse } from "next/server";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import {
  AccountStorageDeletionError,
  hardDeleteAccount,
} from "@/lib/services/account-deletion";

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

  try {
    await hardDeleteAccount(dbId);
  } catch (error) {
    if (error instanceof AccountStorageDeletionError) {
      console.error(`[delete-account] Storage deletion failed for ${error.failedCount} key(s) for user ${dbId}`);
      return NextResponse.json({
        ok: false,
        error: `Could not delete ${error.failedCount} recording(s) from storage. Your account data has not been purged. Please try again.`,
      }, { status: 502 });
    }
    throw error;
  }

  // Delete the Clerk user only after the database transaction commits.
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

  if (warnings.length > 0) {
    return NextResponse.json({
      ok: true,
      warning: warnings.join(" "),
    }, { status: 202 });
  }

  return NextResponse.json({ ok: true });
}
