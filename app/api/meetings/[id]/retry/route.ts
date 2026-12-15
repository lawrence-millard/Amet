// ─── POST /api/meetings/[id]/retry — retry failed processing jobs ───────────

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { retryFailedJobs } from "@/lib/services/recovery";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  const outcome = await retryFailedJobs(id, dbId);
  if (!outcome.ok) {
    return NextResponse.json(
      { ok: false, error: outcome.error },
      { status: outcome.status },
    );
  }

  return NextResponse.json({
    ok: true,
    message: "Failed jobs have been queued for retry.",
  });
}
