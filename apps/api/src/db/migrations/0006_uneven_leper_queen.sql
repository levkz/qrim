CREATE TABLE "course_can_dos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"can_do_key" text NOT NULL,
	"cefr" text NOT NULL,
	"statement" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_exercises" (
	"id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"exercise_key" text NOT NULL,
	"theory_node_id" uuid,
	"can_do_id" uuid,
	"sense_ref" text,
	"spec" jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_lessons" (
	"id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"file_path" text NOT NULL,
	"title" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"markdown_source" text NOT NULL,
	"compiled_doc" jsonb NOT NULL,
	"block_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"theory_refs" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_revisions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"course_id" uuid NOT NULL,
	"version" text NOT NULL,
	"content_hash" text NOT NULL,
	"manifest" jsonb NOT NULL,
	"lexicon_revision" text NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_units" (
	"id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"can_do_ids" text[] DEFAULT '{}' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"source_language" text NOT NULL,
	"target_language" text NOT NULL,
	"cefr_levels" text[] DEFAULT '{}' NOT NULL,
	"license" text NOT NULL,
	"active_revision_id" uuid,
	"author_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "courses_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "theory_nodes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"file_path" text NOT NULL,
	"title" text NOT NULL,
	"markdown_source" text NOT NULL,
	"compiled_doc" jsonb NOT NULL,
	"block_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_lesson_progress" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"course_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"attempted_exercise_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"walkthrough_completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "course_can_dos" ADD CONSTRAINT "course_can_dos_revision_id_course_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."course_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_exercises" ADD CONSTRAINT "course_exercises_revision_id_course_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."course_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_exercises" ADD CONSTRAINT "course_exercises_lesson_id_course_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."course_lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_exercises" ADD CONSTRAINT "course_exercises_theory_node_id_theory_nodes_id_fk" FOREIGN KEY ("theory_node_id") REFERENCES "public"."theory_nodes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_exercises" ADD CONSTRAINT "course_exercises_can_do_id_course_can_dos_id_fk" FOREIGN KEY ("can_do_id") REFERENCES "public"."course_can_dos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_lessons" ADD CONSTRAINT "course_lessons_revision_id_course_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."course_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_lessons" ADD CONSTRAINT "course_lessons_unit_id_course_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."course_units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_revisions" ADD CONSTRAINT "course_revisions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_units" ADD CONSTRAINT "course_units_revision_id_course_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."course_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theory_nodes" ADD CONSTRAINT "theory_nodes_revision_id_course_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."course_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_lesson_progress" ADD CONSTRAINT "user_lesson_progress_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_lesson_progress" ADD CONSTRAINT "user_lesson_progress_lesson_id_course_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."course_lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "course_can_dos_rev_key_uidx" ON "course_can_dos" USING btree ("revision_id","can_do_key");--> statement-breakpoint
CREATE UNIQUE INDEX "course_exercises_rev_key_uidx" ON "course_exercises" USING btree ("revision_id","exercise_key");--> statement-breakpoint
CREATE INDEX "course_exercises_lesson_idx" ON "course_exercises" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "course_exercises_theory_idx" ON "course_exercises" USING btree ("theory_node_id");--> statement-breakpoint
CREATE INDEX "course_exercises_cando_idx" ON "course_exercises" USING btree ("can_do_id");--> statement-breakpoint
CREATE UNIQUE INDEX "course_lessons_rev_slug_uidx" ON "course_lessons" USING btree ("revision_id","slug");--> statement-breakpoint
CREATE INDEX "course_lessons_unit_pos_idx" ON "course_lessons" USING btree ("unit_id","position");--> statement-breakpoint
CREATE INDEX "course_revisions_course_idx" ON "course_revisions" USING btree ("course_id","created_at");--> statement-breakpoint
CREATE INDEX "course_revisions_course_hash_idx" ON "course_revisions" USING btree ("course_id","content_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "course_units_rev_slug_uidx" ON "course_units" USING btree ("revision_id","slug");--> statement-breakpoint
CREATE INDEX "courses_target_lang_idx" ON "courses" USING btree ("target_language");--> statement-breakpoint
CREATE UNIQUE INDEX "theory_nodes_rev_slug_uidx" ON "theory_nodes" USING btree ("revision_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "user_lesson_progress_user_lesson_uidx" ON "user_lesson_progress" USING btree ("user_id","lesson_id");--> statement-breakpoint
CREATE INDEX "user_lesson_progress_user_course_idx" ON "user_lesson_progress" USING btree ("user_id","course_id");