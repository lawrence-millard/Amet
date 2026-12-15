// ─── Search across a user's meetings ─────────────────────────────────────────
//
// Passage-level full-text search over transcript segments and summary text.
// Transcript hits carry the segment id and start time so the UI can jump
// straight to the matching passage. Uses PostgreSQL full-text search
// (websearch_to_tsquery, which supports quoted phrases and OR) with the GIN
// index on transcript_segments.text. Queries shorter than three characters
// fall back to ILIKE, where tsquery matching is unreliable.

import { sql, eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";

export interface PassageHit {
  meetingId: string;
  meetingTitle: string;
  meetingStatus: string;
  meetingCreatedAt: string;
  /** Transcript segment that matched — null for summary hits. */
  segmentId: string | null;
  /** Segment start time in seconds — null for summary hits. */
  matchTime: number | null;
  speakerLabel: string | null;
  /** Plain-text excerpt with the matching words in context. */
  snippet: string;
}

const MAX_HITS = 50;
const MAX_HITS_PER_MEETING = 5;

export async function searchPassages(
  dbId: string,
  rawQuery: string,
): Promise<PassageHit[]> {
  const q = rawQuery.trim();
  if (!q) return [];

  if (q.length < 3) return ilikeSearch(dbId, q);
  return ftsSearch(dbId, q);
}

async function ftsSearch(dbId: string, q: string): Promise<PassageHit[]> {
  // websearch_to_tsquery understands "quoted phrases", or, and -exclusions,
  // so users can quote an exact phrase without special syntax from us.
  const queryFn = sql.raw("websearch_to_tsquery");

  const segmentRows = await db.execute(sql`
    SELECT * FROM (
      SELECT
        m.id AS meeting_id,
        m.title AS meeting_title,
        m.status AS meeting_status,
        m.created_at AS meeting_created_at,
        seg.id AS segment_id,
        seg.start_time_seconds AS match_time,
        seg.speaker_label AS speaker_label,
        ts_headline('english', seg.text, ${queryFn}('english', ${q}),
          'MaxWords=40, MinWords=15, ShortWord=3, MaxFragments=2, FragmentDelimiter=…') AS snippet,
        ts_rank(to_tsvector('english', seg.text), ${queryFn}('english', ${q})) AS rank,
        row_number() OVER (PARTITION BY m.id ORDER BY ts_rank(
          to_tsvector('english', seg.text), ${queryFn}('english', ${q})) DESC) AS per_meeting
      FROM transcript_segments seg
      JOIN meetings m ON m.id = seg.meeting_id
      WHERE m.user_id = ${dbId}::uuid
        AND m.deleted_at IS NULL
        AND to_tsvector('english', seg.text) @@ ${queryFn}('english', ${q})
    ) hits
    WHERE hits.per_meeting <= ${MAX_HITS_PER_MEETING}
    ORDER BY hits.rank DESC
    LIMIT ${MAX_HITS}
  `);

  const summaryRows = await db.execute(sql`
    SELECT * FROM (
      SELECT
        m.id AS meeting_id,
        m.title AS meeting_title,
        m.status AS meeting_status,
        m.created_at AS meeting_created_at,
        NULL::uuid AS segment_id,
        NULL::real AS match_time,
        NULL::text AS speaker_label,
        ts_headline('english', s.raw_text, ${queryFn}('english', ${q}),
          'MaxWords=40, MinWords=15, ShortWord=3, MaxFragments=2, FragmentDelimiter=…') AS snippet,
        ts_rank(to_tsvector('english', s.raw_text), ${queryFn}('english', ${q})) AS rank,
        row_number() OVER (PARTITION BY m.id ORDER BY ts_rank(
          to_tsvector('english', s.raw_text), ${queryFn}('english', ${q})) DESC) AS per_meeting
      FROM summaries s
      JOIN meetings m ON m.id = s.meeting_id
      WHERE m.user_id = ${dbId}::uuid
        AND m.deleted_at IS NULL
        AND to_tsvector('english', s.raw_text) @@ ${queryFn}('english', ${q})
    ) hits
    WHERE hits.per_meeting <= ${MAX_HITS_PER_MEETING}
    ORDER BY hits.rank DESC
    LIMIT ${MAX_HITS}
  `);

  const meetingsWithTranscriptHits = new Set(
    segmentRows.map((r) => String(r.meeting_id)),
  );

  const hits: PassageHit[] = segmentRows.map(toHit);
  // Summary hits only add value for meetings with no transcript hit, where
  // they are the only way into the meeting; otherwise they duplicate a jump.
  for (const r of summaryRows) {
    if (!meetingsWithTranscriptHits.has(String(r.meeting_id))) {
      hits.push(toHit(r));
    }
  }

  return hits;
}

async function ilikeSearch(dbId: string, q: string): Promise<PassageHit[]> {
  const pattern = `%${q.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;

  const segmentRows = await db
    .select({
      meetingId: schema.meetings.id,
      meetingTitle: schema.meetings.title,
      meetingStatus: schema.meetings.status,
      meetingCreatedAt: schema.meetings.createdAt,
      segmentId: schema.transcriptSegments.id,
      matchTime: schema.transcriptSegments.startTimeSeconds,
      speakerLabel: schema.transcriptSegments.speakerLabel,
      text: schema.transcriptSegments.text,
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
    .limit(MAX_HITS);

  const summaryRows = await db
    .select({
      meetingId: schema.meetings.id,
      meetingTitle: schema.meetings.title,
      meetingStatus: schema.meetings.status,
      meetingCreatedAt: schema.meetings.createdAt,
      rawText: schema.summaries.rawText,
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
    .limit(MAX_HITS);

  const hits: PassageHit[] = segmentRows.map((r) => ({
    meetingId: r.meetingId,
    meetingTitle: r.meetingTitle,
    meetingStatus: r.meetingStatus,
    meetingCreatedAt: r.meetingCreatedAt.toISOString(),
    segmentId: r.segmentId,
    matchTime: r.matchTime,
    speakerLabel: r.speakerLabel,
    snippet: r.text,
  }));

  const withSegment = new Set(hits.map((h) => h.meetingId));
  for (const r of summaryRows) {
    if (withSegment.has(r.meetingId)) continue;
    hits.push({
      meetingId: r.meetingId,
      meetingTitle: r.meetingTitle,
      meetingStatus: r.meetingStatus,
      meetingCreatedAt: r.meetingCreatedAt.toISOString(),
      segmentId: null,
      matchTime: null,
      speakerLabel: null,
      snippet: (r.rawText ?? "").slice(0, 300),
    });
  }

  return hits;
}

type RawRow = Record<string, unknown>;

function toHit(r: RawRow): PassageHit {
  const matchTime = r.match_time === null ? null : Number(r.match_time);
  return {
    meetingId: String(r.meeting_id),
    meetingTitle: String(r.meeting_title),
    meetingStatus: String(r.meeting_status),
    meetingCreatedAt: new Date(r.meeting_created_at as string).toISOString(),
    segmentId: r.segment_id === null ? null : String(r.segment_id),
    matchTime: Number.isFinite(matchTime) ? matchTime : null,
    speakerLabel: r.speaker_label === null ? null : String(r.speaker_label),
    snippet: plainSnippet((r.snippet as string) ?? ""),
  };
}

// ts_headline wraps matches in <b> tags; we render plain text, so strip them.
function plainSnippet(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}
