CREATE TABLE "meeting_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meeting_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"include_transcript" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	CONSTRAINT "meeting_shares_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "summary_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"headings" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "private_notes" text;--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "summary_template_id" uuid;--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "summary_language" text DEFAULT 'match' NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting_shares" ADD CONSTRAINT "meeting_shares_meeting_id_meetings_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meetings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summary_templates" ADD CONSTRAINT "summary_templates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meeting_shares_meeting_id_idx" ON "meeting_shares" USING btree ("meeting_id");--> statement-breakpoint
CREATE UNIQUE INDEX "summary_templates_user_name_idx" ON "summary_templates" USING btree ("user_id",lower("name"));--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_summary_template_id_summary_templates_id_fk" FOREIGN KEY ("summary_template_id") REFERENCES "public"."summary_templates"("id") ON DELETE set null ON UPDATE no action;