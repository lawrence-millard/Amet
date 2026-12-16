import { sql } from "drizzle-orm";
import type { SummarySection } from "../lib/summary-sections";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ─── Users ───────────────────────────────────────────────────────────────────
// Mirrors Clerk; keyed by clerk_id so the app never issues its own user IDs.

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkId: text("clerk_id").notNull().unique(),
    email: text("email"),
    name: text("name"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
);

// ─── Summary templates ───────────────────────────────────────────────────────

export const summaryTemplates = pgTable(
  "summary_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    headings: jsonb("headings").notNull().$type<string[]>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("summary_templates_user_name_idx").on(
      t.userId,
      sql`lower(${t.name})`,
    ),
  ],
);

// ─── Meetings ────────────────────────────────────────────────────────────────

export const meetings = pgTable(
  "meetings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    sourceType: text("source_type").notNull().default("upload"), // upload | paste
    audioR2Key: text("audio_r2_key"),
    audioFormat: text("audio_format"),
    audioDurationSeconds: real("audio_duration_seconds"),
    audioSizeBytes: integer("audio_size_bytes"),
    pastedTranscript: text("pasted_transcript"),
    privateNotes: text("private_notes"),
    summaryTemplateId: uuid("summary_template_id").references(
      () => summaryTemplates.id,
      { onDelete: "set null" },
    ),
    summaryLanguage: text("summary_language").notNull().default("match"),
    language: text("language").default("en"),
    status: text("status").notNull().default("uploaded"), // uploaded | processing | completed | failed
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("meetings_user_id_idx").on(t.userId)],
);

// ─── Meeting shares ──────────────────────────────────────────────────────────

export const meetingShares = pgTable(
  "meeting_shares",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    includeTranscript: boolean("include_transcript").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (t) => [index("meeting_shares_meeting_id_idx").on(t.meetingId)],
);

// ─── Processing jobs ─────────────────────────────────────────────────────────

export const processingJobs = pgTable(
  "processing_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id),
    jobType: text("job_type").notNull(), // transcription | summary | action_items
    status: text("status").notNull().default("pending"), // pending | running | completed | failed
    externalId: text("external_id"),
    attempt: integer("attempt").notNull().default(1),
    maxAttempts: integer("max_attempts").notNull().default(3),
    lastError: text("last_error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("processing_jobs_meeting_id_idx").on(t.meetingId)],
);

// ─── Transcript segments ─────────────────────────────────────────────────────

export const transcriptSegments = pgTable(
  "transcript_segments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id),
    segmentIndex: integer("segment_index").notNull(),
    speakerLabel: text("speaker_label"),
    startTimeSeconds: real("start_time_seconds").notNull(),
    endTimeSeconds: real("end_time_seconds").notNull(),
    text: text("text").notNull(),
  },
  (t) => [
    index("transcript_segments_meeting_id_idx").on(t.meetingId),
    uniqueIndex("transcript_segments_meeting_seg_idx").on(
      t.meetingId,
      t.segmentIndex,
    ),
  ],
);

// ─── Summaries ───────────────────────────────────────────────────────────────

export const summaries = pgTable(
  "summaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .unique()
      .references(() => meetings.id),
    headings: jsonb("headings").notNull().$type<SummarySection[]>(),
    rawText: text("raw_text"),
    generatedAt: timestamp("generated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

// ─── Action items ────────────────────────────────────────────────────────────

export const actionItems = pgTable(
  "action_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id),
    description: text("description").notNull(),
    ownerHint: text("owner_hint"),
    done: boolean("done").notNull().default(false),
    segmentId: uuid("segment_id").references(() => transcriptSegments.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("action_items_meeting_id_idx").on(t.meetingId)],
);

// ─── Q&A entries ─────────────────────────────────────────────────────────────

export const qaEntries = pgTable(
  "qa_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    citations: jsonb("citations").notNull().$type<
      { segmentId: string; textSnippet: string }[]
    >(),
    askedAt: timestamp("asked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("qa_entries_meeting_id_idx").on(t.meetingId)],
);

// ─── Full-text search — GIN index created via migration SQL ──────────────────
// transcript_segments.text is indexed with a tsvector GIN index for
// fast full-text search. The migration (see drizzle/) creates the index
// and the tsvector is computed at query time via to_tsvector('english', text).

// ─── Legacy table (Phase 1) ──────────────────────────────────────────────────

export const waitlistEntries = pgTable("waitlist_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  source: text("source").notNull().default("landing"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ─── Landing page funnel events ──────────────────────────────────────────────
// Anonymous counters for the waitlist funnel (no PII): page views and form
// engagement arrive from the browser, submits and successes are recorded
// server-side by the waitlist route. Drop-off is the gap between consecutive
// event counts.

export const landingEvents = pgTable(
  "landing_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    event: text("event").notNull(),
    source: text("source").notNull().default("landing"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("landing_events_event_idx").on(t.event)],
);
