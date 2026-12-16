import { sql } from "drizzle-orm";
import { db } from "@/db";

export const ACTION_PAGE_SIZE = 50;
const MAX_QUERY_LENGTH = 200;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ActionStatusFilter = "open" | "done";

export interface ActionCentreFilters {
  status: ActionStatusFilter;
  owner: string | null;
  meetingId: string | null;
  q: string | null;
  page: number;
}

export interface ActionCentreItem {
  id: string;
  meetingId: string;
  description: string;
  ownerHint: string | null;
  done: boolean;
  segmentId: string | null;
  createdAt: string;
  updatedAt: string;
  meetingTitle: string;
  meetingStatus: string;
  meetingCreatedAt: string;
}

export function parseActionCentreQuery(params: URLSearchParams):
  | { ok: true; filters: ActionCentreFilters }
  | { ok: false; error: string } {
  const rawStatus = params.get("status") ?? "open";
  if (rawStatus !== "open" && rawStatus !== "done") {
    return { ok: false, error: "Status must be open or done." };
  }

  const owner = params.get("owner")?.trim() || null;
  const q = params.get("q")?.trim() || null;
  if ((owner && owner.length > MAX_QUERY_LENGTH) || (q && q.length > MAX_QUERY_LENGTH)) {
    return { ok: false, error: `Filters must be ${MAX_QUERY_LENGTH} characters or fewer.` };
  }

  const meetingId = params.get("meetingId")?.trim() || null;
  if (meetingId && !UUID_PATTERN.test(meetingId)) {
    return { ok: false, error: "Meeting filter is invalid." };
  }

  const rawPage = params.get("page") ?? "1";
  if (!/^\d+$/.test(rawPage)) {
    return { ok: false, error: "Page must be a positive integer." };
  }
  const page = Number(rawPage);
  if (!Number.isSafeInteger(page) || page < 1) {
    return { ok: false, error: "Page must be a positive integer." };
  }

  return { ok: true, filters: { status: rawStatus, owner, meetingId, q, page } };
}

export async function listActionCentre(userId: string, filters: ActionCentreFilters) {
  const where = actionWhere(userId, filters);
  const countRows = await db.execute<{ open: number | string; done: number | string }>(sql`
    SELECT
      count(*) FILTER (WHERE a.done = false)::int AS open,
      count(*) FILTER (WHERE a.done = true)::int AS done
    FROM action_items a
    JOIN meetings m ON m.id = a.meeting_id
    ${where}
  `);
  const counts = {
    open: Number(countRows[0]?.open ?? 0),
    done: Number(countRows[0]?.done ?? 0),
  };
  const total = filters.status === "open" ? counts.open : counts.done;
  const totalPages = Math.max(1, Math.ceil(total / ACTION_PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);

  const listWhere = sql`${where} AND a.done = ${filters.status === "done"}`;
  const [rows, owners, meetings] = await Promise.all([
    db.execute(sql`
      SELECT
        a.id, a.meeting_id, a.description, a.owner_hint, a.done, a.segment_id,
        a.created_at, a.updated_at,
        m.title AS meeting_title, m.status AS meeting_status,
        m.created_at AS meeting_created_at
      FROM action_items a
      JOIN meetings m ON m.id = a.meeting_id
      ${listWhere}
      ORDER BY m.created_at DESC, a.created_at ASC, a.id ASC
      LIMIT ${ACTION_PAGE_SIZE} OFFSET ${(page - 1) * ACTION_PAGE_SIZE}
    `),
    db.execute(sql`
      SELECT a.owner_hint AS owner
      FROM action_items a
      JOIN meetings m ON m.id = a.meeting_id
      WHERE m.user_id = ${userId}::uuid
        AND m.deleted_at IS NULL
        AND a.owner_hint IS NOT NULL
        AND btrim(a.owner_hint) <> ''
      GROUP BY a.owner_hint
      ORDER BY lower(a.owner_hint), a.owner_hint
    `),
    db.execute(sql`
      SELECT m.id, m.title, m.status, m.created_at
      FROM meetings m
      WHERE m.user_id = ${userId}::uuid
        AND m.deleted_at IS NULL
        AND EXISTS (SELECT 1 FROM action_items a WHERE a.meeting_id = m.id)
      GROUP BY m.id, m.title, m.status, m.created_at
      ORDER BY m.created_at DESC
    `),
  ]);

  return {
    actions: rows.map(toAction),
    counts,
    owners: owners.map((row) => String(row.owner)),
    meetings: meetings.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      status: String(row.status),
      createdAt: isoDate(row.created_at),
    })),
    pagination: {
      page,
      pageSize: ACTION_PAGE_SIZE,
      total,
      totalPages,
      hasPreviousPage: page > 1,
      hasNextPage: page < totalPages,
    },
  };
}

function actionWhere(userId: string, filters: ActionCentreFilters) {
  const pattern = filters.q ? `%${escapeLike(filters.q)}%` : null;
  return sql`
    WHERE m.user_id = ${userId}::uuid
      AND m.deleted_at IS NULL
      ${filters.owner ? sql`AND a.owner_hint = ${filters.owner}` : sql``}
      ${filters.meetingId ? sql`AND a.meeting_id = ${filters.meetingId}::uuid` : sql``}
      ${pattern ? sql`AND (a.description ILIKE ${pattern} OR m.title ILIKE ${pattern})` : sql``}
  `;
}

function escapeLike(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function toAction(row: Record<string, unknown>): ActionCentreItem {
  return {
    id: String(row.id),
    meetingId: String(row.meeting_id),
    description: String(row.description),
    ownerHint: row.owner_hint === null ? null : String(row.owner_hint),
    done: Boolean(row.done),
    segmentId: row.segment_id === null ? null : String(row.segment_id),
    createdAt: isoDate(row.created_at),
    updatedAt: isoDate(row.updated_at),
    meetingTitle: String(row.meeting_title),
    meetingStatus: String(row.meeting_status),
    meetingCreatedAt: isoDate(row.meeting_created_at),
  };
}

function isoDate(value: unknown) {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}
