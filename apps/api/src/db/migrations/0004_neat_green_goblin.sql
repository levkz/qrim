CREATE TABLE "loadouts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"slug" text,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"sources" jsonb NOT NULL,
	"filters" jsonb NOT NULL,
	"session" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "loadouts_user_idx" ON "loadouts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "loadouts_user_slug_idx" ON "loadouts" USING btree ("user_id","slug");