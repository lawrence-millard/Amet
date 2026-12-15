// ─── PATCH /api/meetings/[id]/actions/[actionId] — toggle/edit action item ───

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; actionId: string }> },
) {
  const { dbId } = await requireUser();
  const { id, actionId } = await params;

  // Verify meeting belongs to user
  const meeting = await db.query.meetings.findFirst({
    where: and(
      eq(schema.meetings.id, id),
      eq(schema.meetings.userId, dbId),
      isNull(schema.meetings.deletedAt),
    ),
  });

  if (!meeting) {
    return NextResponse.json(
      { ok: false, error: "Meeting not found." },
      { status: 404 },
    );
  }

  const action = await db.query.actionItems.findFirst({
    where: and(
      eq(schema.actionItems.id, actionId),
      eq(schema.actionItems.meetingId, id),
    ),
  });

  if (!action) {
    return NextResponse.json(
      { ok: false, error: "Action item not found." },
      { status: 404 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };

  if (typeof body.done === "boolean") updates.done = body.done;
  if (typeof body.description === "string" && body.description.trim()) {
    updates.description = body.description.trim();
  }
  if (body.hasOwnProperty("ownerHint")) {
    updates.ownerHint =
      typeof body.ownerHint === "string" && body.ownerHint.trim()
        ? body.ownerHint.trim()
        : null;
  }

  if (Object.keys(updates).length === 1) {
    return NextResponse.json(
      { ok: false, error: "No valid fields to update." },
      { status: 400 },
    );
  }

  await db
    .update(schema.actionItems)
    .set(updates)
    .where(eq(schema.actionItems.id, actionId));

  return NextResponse.json({
    ok: true,
    action: {
      id: actionId,
      description: updates.description ?? action.description,
      ownerHint:
        "ownerHint" in updates ? updates.ownerHint : action.ownerHint,
      done: "done" in updates ? updates.done : action.done,
    },
  });
}
