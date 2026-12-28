CREATE TABLE "annotations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"block_id" text,
	"selector" jsonb,
	"note_markdown" text,
	"outbound_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_course_chapters" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"course_id" uuid NOT NULL,
	"after_unit_id" uuid,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"markdown_source" text DEFAULT '' NOT NULL,
	"compiled_doc" jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "annotations_user_target_idx" ON "annotations" USING btree ("user_id","target_type","target_id");--> statement-breakpoint
CREATE INDEX "annotations_user_kind_idx" ON "annotations" USING btree ("user_id","kind");--> statement-breakpoint
CREATE INDEX "annotations_user_created_idx" ON "annotations" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "user_course_chapters_user_course_idx" ON "user_course_chapters" USING btree ("user_id","course_id","position");--> statement-breakpoint
CREATE INDEX "user_course_chapters_user_slug_idx" ON "user_course_chapters" USING btree ("user_id","course_id","slug");