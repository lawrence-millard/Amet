// ─── POST /api/meetings/[id]/upload-url — fresh presigned URL for a retry ───
//
// A failed or blocked browser PUT (network loss, CORS, an expired link) leaves
// the meeting in 'awaiting_upload'. Reissuing a presigned URL for the same
// meeting lets the user retry the upload without creating an orphan meeting.

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { freshUploadUrl } from "@/lib/services/recovery";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  const outcome = await freshUploadUrl(id, dbId);
  if (!outcome.ok) {
    return NextResponse.json(
      { ok: false, error: outcome.error },
      { status: outcome.status },
    );
  }

  return NextResponse.json({
    ok: true,
    uploadUrl: outcome.uploadUrl,
    contentType: outcome.contentType,
  });
}
