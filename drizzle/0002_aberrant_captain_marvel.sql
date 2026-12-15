CREATE TABLE "qa_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meeting_id" uuid NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"citations" jsonb NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "qa_entries" ADD CONSTRAINT "qa_entries_meeting_id_meetings_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meetings"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "qa_entries_meeting_id_idx" ON "qa_entries" USING btree ("meeting_id");
--> statement-breakpoint
-- Full-text search: GIN index on transcript_segments.text for fast tsvector queries
CREATE INDEX "transcript_segments_text_fts_idx" ON "transcript_segments" USING gin (to_tsvector('english', "text"));
