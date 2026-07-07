-- Strata schema baseline (squashed 2026-07).
--
-- This single migration replaces the previous 31 incremental migrations,
-- which had drifted from the application schema: they encoded an abandoned
-- Supabase-auth generation (auth.users triggers, RLS keyed on auth.uid(),
-- a users.auth_id uuid, and a password_hash drop) that the custom-JWT app
-- never used. The source of truth is shared/schema.ts (applied in dev via
-- 'drizzle-kit push'); this file mirrors it exactly so 'supabase db reset'
-- and 'drizzle-kit migrate' produce the same database the app expects.

CREATE TYPE "public"."pipeline_status" AS ENUM('pending', 'running', 'paused', 'done', 'error');
CREATE TYPE "public"."tier" AS ENUM('free', 'pro');
CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "books" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(255) NOT NULL,
	"title" text NOT NULL,
	"author" varchar(255) NOT NULL,
	"gutenberg_url" text,
	"gutenberg_id" varchar(50),
	"description" text,
	"cover_image_url" text,
	"raw_text" text,
	"processing_stage" varchar(100),
	"status" varchar(50) DEFAULT 'processing' NOT NULL,
	"is_sleep_rated" boolean DEFAULT false NOT NULL,
	"art_style" text,
	"voice_id" varchar(255),
	"total_episodes" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "books_slug_unique" UNIQUE("slug")
);

CREATE TABLE "character_voices" (
	"id" serial PRIMARY KEY NOT NULL,
	"book_id" integer NOT NULL,
	"character_name" text NOT NULL,
	"voice_id" varchar(255),
	"is_narrator" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "character_voices_book_character_key" UNIQUE("book_id","character_name")
);

CREATE TABLE "chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"thread_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"episode_id" integer,
	"role" varchar(20) NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "chat_threads" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"book_id" integer,
	"episode_id" integer,
	"title" varchar(255) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "episodes" (
	"id" serial PRIMARY KEY NOT NULL,
	"book_id" integer NOT NULL,
	"slug" varchar(255) NOT NULL,
	"title" text NOT NULL,
	"episode_number" integer NOT NULL,
	"chapter_ref" varchar(255),
	"duration_seconds" integer,
	"duration_narration_secs" integer,
	"duration_commentary_secs" integer,
	"duration_intro_secs" integer,
	"duration_outro_secs" integer,
	"audio_url_full" text,
	"audio_url_narration" text,
	"audio_url_atmosphere" text,
	"audio_url_standard" text,
	"audio_url_essentials" text,
	"audio_url_highlights" text,
	"transcript" text,
	"transcript_standard" text,
	"transcript_essentials" text,
	"transcript_highlights" text,
	"commentary" text,
	"commentary_status" varchar(20) DEFAULT 'pending_review' NOT NULL,
	"commentary_verification" jsonb,
	"commentary_reviewed_at" timestamp,
	"scene_mood" varchar(100),
	"atmosphere_prompt" text,
	"segment_type" varchar(100),
	"must_read" boolean DEFAULT false NOT NULL,
	"most_quoted_passages" text,
	"characters" text,
	"speaker_transcript" text,
	"image_url" text,
	"image_prompt" text,
	"video_short_url" text,
	"tts_provider" varchar(20),
	"transcript_cues" jsonb,
	"published_at" timestamp,
	"error_message" text,
	"status" varchar(50) DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "episodes_book_episode_number_key" UNIQUE("book_id","episode_number")
);

CREATE TABLE "highlights" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"book_id" integer NOT NULL,
	"episode_id" integer NOT NULL,
	"position_seconds" integer NOT NULL,
	"text_snippet" text NOT NULL,
	"annotation" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"book_id" integer NOT NULL,
	"episode_id" integer NOT NULL,
	"position_seconds" integer NOT NULL,
	"text_snippet" text,
	"annotation" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "pipeline_jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"book_id" integer NOT NULL,
	"status" "pipeline_status" DEFAULT 'pending' NOT NULL,
	"current_step" varchar(100),
	"steps_log" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"total_episodes" integer DEFAULT 0 NOT NULL,
	"episodes_done" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"max_chars" integer,
	"text_only" boolean DEFAULT false NOT NULL,
	"skip_commentary" boolean DEFAULT false NOT NULL,
	"custom_instructions" text,
	"multi_voice" boolean DEFAULT false NOT NULL,
	"episode_length" varchar(10) DEFAULT 'long' NOT NULL,
	"llm_provider" varchar(30) DEFAULT 'anthropic' NOT NULL,
	"llm_model" varchar(100),
	"commentary_prompt" text,
	"estimated_cost_cents" integer DEFAULT 0 NOT NULL,
	"llm_tokens_used" integer DEFAULT 0 NOT NULL,
	"audio_seconds_generated" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "stripe_webhook_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"processed_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "waitlist" (
	"id" serial PRIMARY KEY,
	"email" varchar(255) NOT NULL UNIQUE,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "user_progress" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"book_id" integer NOT NULL,
	"episode_id" integer NOT NULL,
	"position_seconds" integer DEFAULT 0 NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	"sleep_position" integer,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_progress_user_book_episode_key" UNIQUE("user_id","book_id","episode_id")
);

CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"auth_id" uuid,
	"password_hash" text,
	"email" varchar(255) NOT NULL,
	"stripe_customer_id" varchar(255),
	"stripe_subscription_id" varchar(255),
	"stripe_subscription_status" varchar(50) DEFAULT 'inactive' NOT NULL,
	"name" varchar(255),
	"preferred_voice" varchar(30) DEFAULT 'adam' NOT NULL,
	"tier" "tier" DEFAULT 'free' NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"streak_days" integer DEFAULT 0 NOT NULL,
	"last_active_date" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_auth_id_unique" UNIQUE("auth_id"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);

ALTER TABLE "character_voices" ADD CONSTRAINT "character_voices_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_thread_id_chat_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."chat_threads"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_episode_id_episodes_id_fk" FOREIGN KEY ("episode_id") REFERENCES "public"."episodes"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_episode_id_episodes_id_fk" FOREIGN KEY ("episode_id") REFERENCES "public"."episodes"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "episodes" ADD CONSTRAINT "episodes_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "highlights" ADD CONSTRAINT "highlights_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "highlights" ADD CONSTRAINT "highlights_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "highlights" ADD CONSTRAINT "highlights_episode_id_episodes_id_fk" FOREIGN KEY ("episode_id") REFERENCES "public"."episodes"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "notes" ADD CONSTRAINT "notes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "notes" ADD CONSTRAINT "notes_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "notes" ADD CONSTRAINT "notes_episode_id_episodes_id_fk" FOREIGN KEY ("episode_id") REFERENCES "public"."episodes"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "pipeline_jobs" ADD CONSTRAINT "pipeline_jobs_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_episode_id_episodes_id_fk" FOREIGN KEY ("episode_id") REFERENCES "public"."episodes"("id") ON DELETE cascade ON UPDATE no action;
-- ---------------------------------------------------------------------------
-- Row Level Security (defense-in-depth for the Supabase deployment)
-- ---------------------------------------------------------------------------
-- The application connects with the direct Postgres role via DATABASE_URL,
-- which BYPASSES RLS. Enabling RLS with NO anon/authenticated policies means
-- Supabase's public PostgREST endpoint and anon key cannot read or write these
-- tables directly — only the trusted server can. (The previous auth.uid()-based
-- policies belonged to the abandoned Supabase-Auth generation and were removed
-- along with the custom-JWT reconciliation.)
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "books" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "episodes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "character_voices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pipeline_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_progress" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "highlights" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "chat_threads" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "chat_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stripe_webhook_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "waitlist" ENABLE ROW LEVEL SECURITY;
