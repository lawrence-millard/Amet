// ─── GET /api/actions — bounded action list across the user's meetings ──────

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { listActionCentre, parseActionCentreQuery } from "@/lib/action-centre";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { dbId } = await requireUser();
  const parsed = parseActionCentreQuery(new URL(request.url).searchParams);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  const result = await listActionCentre(dbId, parsed.filters);
  return NextResponse.json({ ok: true, ...result });
}
