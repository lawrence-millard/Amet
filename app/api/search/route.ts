// ─── GET /api/search?q= — passage search across user's meetings ─────────────
//
// Full-text search over transcript segments and summaries. Each hit carries
// the meeting, the matching passage (segment id + start time) so the UI can
// jump straight to the moment. See lib/search.ts for the query details.

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { checkUserRateLimit } from "@/lib/api-rate-limit";
import { searchPassages } from "@/lib/search";

export async function GET(request: Request) {
  const { dbId } = await requireUser();

  const limited = checkUserRateLimit(dbId, "search");
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";

  if (!q) {
    return NextResponse.json(
      { ok: false, error: "Search query is required." },
      { status: 400 },
    );
  }

  const results = await searchPassages(dbId, q);
  return NextResponse.json({ results });
}
