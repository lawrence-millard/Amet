// ─── GET /api/search?q= — full-text search across user's meetings ──────────
//
// Uses PostgreSQL full-text search (to_tsvector / to_tsquery) with a GIN
// index on transcript_segments.text. Falls back to ILIKE for queries shorter
// than the tsquery minimum word length (3 characters).

import { NextResponse } from "next/server";
import { sql, eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { checkUserRateLimit } from "@/lib/api-rate-limit";

export async function GET(request: Request) {
  const { dbId } = await requireUser();

  const limited = checkUserRateLimit(dbId, "search");
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();

  if (!q || q.length === 0) {
    return NextResponse.json(
      { ok: false, error: "Search query is required." },
      { status: 400 },
    );
  }

  // For very short queries (1-2 chars), fall back to ILIKE since
  // to_tsquery requires at least 3 characters for English.
  if (q.length < 3) {
    return ilikeSearch(dbId, q);
  }

  return ftsSearch(dbId, q);
}

async function ftsSearch(dbId: string, q: string) {
  // Build a tsquery from the search terms. Plainto_tsquery normalizes
  // and ANDs the terms.
  const rows = await db.execute(sql`
    SELECT DISTINCT ON (m.id)
      m.id AS meeting_id,
      m.title AS meeting_title,
      m.status AS meeting_status,
      m.created_at AS meeting_created_at,
      ts_headline('english', seg.text, plainto_tsquery('english', ${q}),
        'MaxWords=40, MinWords=15, ShortWord=3, MaxFragments=2, FragmentDelimiter=...') AS excerpt,
      seg.start_time_seconds AS match_time,
      ts_rank(to_tsvector('english', seg.text), plainto_tsquery('english', ${q})) AS rank
    FROM transcript_segments seg
    JOIN meetings m ON m.id = seg.meeting_id
    WHERE m.user_id = ${dbId}::uuid
      AND m.deleted_at IS NULL
      AND to_tsvector('english', seg.text) @@ plainto_tsquery('english', ${q})
    ORDER BY m.id, rank DESC
    LIMIT 50
  `);

  // Also search in summary raw text
  const summaryRows = await db.execute(sql`
    SELECT DISTINCT ON (m.id)
      m.id AS meeting_id,
      m.title AS meeting_title,
      m.status AS meeting_status,
      m.created_at AS meeting_created_at,
      ts_headline('english', s.raw_text, plainto_tsquery('english', ${q}),
        'MaxWords=40, MinWords=15, ShortWord=3, MaxFragments=2, FragmentDelimiter=...') AS excerpt,
      NULL::real AS match_time,
      ts_rank(to_tsvector('english', s.raw_text), plainto_tsquery('english', ${q})) AS rank
    FROM summaries s
    JOIN meetings m ON m.id = s.meeting_id
    WHERE m.user_id = ${dbId}::uuid
      AND m.deleted_at IS NULL
      AND to_tsvector('english', s.raw_text) @@ plainto_tsquery('english', ${q})
    ORDER BY m.id, rank DESC
    LIMIT 50
  `);

  // Merge and deduplicate results from both sources
  const seen = new Set<string>();
  const results: Array<{
    meetingId: string;
    meetingTitle: string;
    meetingStatus: string;
    meetingCreatedAt: string;
    excerpt: string;
    matchTime: number | null;
  }> = [];

  const addRow = (r: Record<string, unknown>) => {
    const id = r.meeting_id as string;
    if (seen.has(id)) return;
    seen.add(id);
    results.push({
      meetingId: id,
      meetingTitle: r.meeting_title as string,
      meetingStatus: r.meeting_status as string,
      meetingCreatedAt: new Date(r.meeting_created_at as string).toISOString(),
      excerpt: (r.excerpt as string) ?? "",
      matchTime: r.match_time as number | null,
    });
  };

  for (const r of rows) addRow(r as unknown as Record<string, unknown>);
  for (const r of summaryRows) addRow(r as unknown as Record<string, unknown>);

  return NextResponse.json({ results });
}

async function ilikeSearch(dbId: string, q: string) {
  const pattern = `%${q.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;

  const segmentHits = await db
    .select({
      meetingId: schema.transcriptSegments.meetingId,
      excerpt: schema.transcriptSegments.text,
    })
    .from(schema.transcriptSegments)
    .innerJoin(schema.meetings, eq(schema.transcriptSegments.meetingId, schema.meetings.id))
    .where(
      and(
        eq(schema.meetings.userId, dbId),
        isNull(schema.meetings.deletedAt),
        sql`${schema.transcriptSegments.text} ILIKE ${pattern}`,
      ),
    )
    .limit(50);

  const summaryHits = await db
    .select({
      meetingId: schema.summaries.meetingId,
      excerpt: schema.summaries.rawText,
    })
    .from(schema.summaries)
    .innerJoin(schema.meetings, eq(schema.summaries.meetingId, schema.meetings.id))
    .where(
      and(
        eq(schema.meetings.userId, dbId),
        isNull(schema.meetings.deletedAt),
        sql`${schema.summaries.rawText} ILIKE ${pattern}`,
      ),
    )
    .limit(50);

  // Get meeting titles for all hits
  const seen = new Set<string>();
  const meetingIds = new Set<string>();
  for (const h of [...segmentHits, ...summaryHits]) {
    if (!seen.has(h.meetingId)) {
      seen.add(h.meetingId);
      meetingIds.add(h.meetingId);
    }
  }

  const results: Array<{
    meetingId: string;
    meetingTitle: string;
    meetingStatus: string;
    meetingCreatedAt: string;
    excerpt: string;
    matchTime: number | null;
  }> = [];

  if (meetingIds.size > 0) {
    const meetings = await db.query.meetings.findMany({
      where: (m, { inArray }) => inArray(m.id, [...meetingIds]),
    });

    for (const m of meetings) {
      const hit = segmentHits.find((h) => h.meetingId === m.id) ??
        summaryHits.find((h) => h.meetingId === m.id);
      if (!hit) continue;

      results.push({
        meetingId: m.id,
        meetingTitle: m.title,
        meetingStatus: m.status,
        meetingCreatedAt: m.createdAt!.toISOString(),
        excerpt: hit.excerpt?.slice(0, 300) ?? "",
        matchTime: null,
      });
    }
  }

  return NextResponse.json({ results });
}
