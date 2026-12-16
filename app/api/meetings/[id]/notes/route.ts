// ─── PATCH /api/meetings/:id/notes — save private guidance only ─────────────

import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { parsePrivateNotes } from "@/lib/validation";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }
  if (!("privateNotes" in body)) {
    return NextResponse.json(
      { ok: false, error: "Private notes are required." },
      { status: 400 },
    );
  }

  const parsed = parsePrivateNotes(body.privateNotes);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  const meeting = await db.query.meetings.findFirst({
    where: and(
      eq(schema.meetings.id, id),
      eq(schema.meetings.userId, dbId),
      isNull(schema.meetings.deletedAt),
    ),
  });
  if (!meeting) {
    return NextResponse.json({ ok: false, error: "Meeting not found." }, { status: 404 });
  }

  await db
    .update(schema.meetings)
    .set({ privateNotes: parsed.privateNotes, updatedAt: new Date() })
    .where(and(eq(schema.meetings.id, id), eq(schema.meetings.userId, dbId)));

  return NextResponse.json({ ok: true, privateNotes: parsed.privateNotes });
}
