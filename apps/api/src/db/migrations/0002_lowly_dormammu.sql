CREATE TABLE "concepts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" text,
	"domain_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "concepts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "deck_cards" (
	"id" uuid PRIMARY KEY NOT NULL,
	"deck_id" uuid NOT NULL,
	"sense_id" uuid,
	"front" text NOT NULL,
	"back" text NOT NULL,
	"accepted_answers" text[] DEFAULT '{}' NOT NULL,
	"facets" jsonb DEFAULT '{"topics":[],"grammar":[],"userTags":[]}'::jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "deck_facets" (
	"deck_id" uuid NOT NULL,
	"facet_key" text NOT NULL,
	"facet_value" text NOT NULL,
	"card_count" integer NOT NULL,
	CONSTRAINT "deck_facets_deck_id_facet_key_facet_value_pk" PRIMARY KEY("deck_id","facet_key","facet_value")
);
--> statement-breakpoint
CREATE TABLE "decks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"language_code" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "example_senses" (
	"example_id" uuid NOT NULL,
	"sense_id" uuid NOT NULL,
	CONSTRAINT "example_senses_example_id_sense_id_pk" PRIMARY KEY("example_id","sense_id")
);
--> statement-breakpoint
CREATE TABLE "examples" (
	"id" uuid PRIMARY KEY NOT NULL,
	"language_id" uuid NOT NULL,
	"text" text NOT NULL,
	"translation" text,
	"provenance" text NOT NULL,
	"license" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "forms" (
	"id" uuid PRIMARY KEY NOT NULL,
	"lexeme_id" uuid NOT NULL,
	"surface" text NOT NULL,
	"features" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "languages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"bcp47_code" text NOT NULL,
	"variety" text DEFAULT '' NOT NULL,
	"script" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"native_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lexemes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"language_id" uuid NOT NULL,
	"lemma" text NOT NULL,
	"pos" text NOT NULL,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pronunciations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"lexeme_id" uuid,
	"form_id" uuid,
	"ipa" text,
	"variety" text,
	"speaker_id" text,
	"audio_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "senses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"lexeme_id" uuid NOT NULL,
	"concept_id" uuid,
	"gloss" text NOT NULL,
	"register" text,
	"cefr" text,
	"frequency_rank" integer,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "smart_tags" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"query" text NOT NULL,
	"parsed_ast" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "deck_cards" ADD CONSTRAINT "deck_cards_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_facets" ADD CONSTRAINT "deck_facets_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_senses" ADD CONSTRAINT "example_senses_example_id_examples_id_fk" FOREIGN KEY ("example_id") REFERENCES "public"."examples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_senses" ADD CONSTRAINT "example_senses_sense_id_senses_id_fk" FOREIGN KEY ("sense_id") REFERENCES "public"."senses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "examples" ADD CONSTRAINT "examples_language_id_languages_id_fk" FOREIGN KEY ("language_id") REFERENCES "public"."languages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forms" ADD CONSTRAINT "forms_lexeme_id_lexemes_id_fk" FOREIGN KEY ("lexeme_id") REFERENCES "public"."lexemes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lexemes" ADD CONSTRAINT "lexemes_language_id_languages_id_fk" FOREIGN KEY ("language_id") REFERENCES "public"."languages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pronunciations" ADD CONSTRAINT "pronunciations_lexeme_id_lexemes_id_fk" FOREIGN KEY ("lexeme_id") REFERENCES "public"."lexemes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pronunciations" ADD CONSTRAINT "pronunciations_form_id_forms_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."forms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "senses" ADD CONSTRAINT "senses_lexeme_id_lexemes_id_fk" FOREIGN KEY ("lexeme_id") REFERENCES "public"."lexemes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "senses" ADD CONSTRAINT "senses_concept_id_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."concepts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deck_cards_deck_pos_idx" ON "deck_cards" USING btree ("deck_id","position");--> statement-breakpoint
CREATE INDEX "decks_user_idx" ON "decks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "forms_lexeme_idx" ON "forms" USING btree ("lexeme_id");--> statement-breakpoint
CREATE UNIQUE INDEX "languages_code_variety_script_uidx" ON "languages" USING btree ("bcp47_code","variety","script");--> statement-breakpoint
CREATE INDEX "lexemes_lang_lemma_idx" ON "lexemes" USING btree ("language_id","lemma");--> statement-breakpoint
CREATE INDEX "pronunciations_lexeme_idx" ON "pronunciations" USING btree ("lexeme_id");--> statement-breakpoint
CREATE INDEX "senses_lexeme_idx" ON "senses" USING btree ("lexeme_id");--> statement-breakpoint
CREATE INDEX "senses_concept_idx" ON "senses" USING btree ("concept_id");--> statement-breakpoint
CREATE INDEX "smart_tags_user_idx" ON "smart_tags" USING btree ("user_id");