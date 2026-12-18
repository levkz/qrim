CREATE TABLE "cards" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"deck_id" uuid,
	"target_item_type" text NOT NULL,
	"target_item_id" uuid NOT NULL,
	"target_revision" text,
	"sense_id" uuid,
	"lexeme_id" uuid,
	"sibling_group_key" text,
	"skill_template" text NOT NULL,
	"direction" text NOT NULL,
	"state" text DEFAULT 'new' NOT NULL,
	"stability" double precision DEFAULT 0 NOT NULL,
	"difficulty" double precision DEFAULT 0 NOT NULL,
	"reps" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"scheduled_days" integer DEFAULT 0 NOT NULL,
	"learning_step" integer DEFAULT 0 NOT NULL,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_review_at" timestamp with time zone,
	"buried_until" timestamp with time zone,
	"suspended" boolean DEFAULT false NOT NULL,
	"scheduler_id" text DEFAULT 'fsrs-6' NOT NULL,
	"params_hash" text NOT NULL,
	"desired_retention" double precision DEFAULT 0.9 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "review_log" (
	"review_id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"card_id" uuid NOT NULL,
	"target_item_type" text NOT NULL,
	"target_item_id" uuid NOT NULL,
	"target_revision" text,
	"review_time" timestamp with time zone NOT NULL,
	"day_cutoff_offset_mins" integer NOT NULL,
	"timezone" text NOT NULL,
	"rating" integer NOT NULL,
	"state_before" text NOT NULL,
	"state_after" text NOT NULL,
	"review_type" text DEFAULT 'scheduled' NOT NULL,
	"elapsed_seconds" integer DEFAULT 0 NOT NULL,
	"scheduled_interval_days" integer DEFAULT 0 NOT NULL,
	"d_before" double precision NOT NULL,
	"s_before" double precision NOT NULL,
	"d_after" double precision NOT NULL,
	"s_after" double precision NOT NULL,
	"scheduler_id" text DEFAULT 'fsrs-6' NOT NULL,
	"params_hash" text NOT NULL,
	"skill_template" text NOT NULL,
	"direction" text NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"answer_given" text,
	"correct" boolean,
	"hint_used" boolean DEFAULT false NOT NULL,
	"client_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "review_log" ADD CONSTRAINT "review_log_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cards_user_target_skill_dir_uidx" ON "cards" USING btree ("user_id","target_item_type","target_item_id","skill_template","direction") WHERE "cards"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "cards_user_due_idx" ON "cards" USING btree ("user_id","due_at","id");--> statement-breakpoint
CREATE INDEX "cards_user_deck_idx" ON "cards" USING btree ("user_id","deck_id");--> statement-breakpoint
CREATE INDEX "cards_user_sense_idx" ON "cards" USING btree ("user_id","sense_id");--> statement-breakpoint
CREATE INDEX "cards_user_lexeme_idx" ON "cards" USING btree ("user_id","lexeme_id");--> statement-breakpoint
CREATE INDEX "cards_user_sibling_group_idx" ON "cards" USING btree ("user_id","sibling_group_key");--> statement-breakpoint
CREATE INDEX "review_log_user_time_idx" ON "review_log" USING btree ("user_id","review_time","review_id");--> statement-breakpoint
CREATE INDEX "review_log_card_time_idx" ON "review_log" USING btree ("card_id","review_time");--> statement-breakpoint
CREATE INDEX "review_log_user_type_idx" ON "review_log" USING btree ("user_id","review_type");