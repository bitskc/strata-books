import {
  pgTable,
  serial,
  text,
  varchar,
  boolean,
  timestamp,
  integer,
  jsonb,
  pgEnum,
  uuid,
  unique,
  uniqueIndex,
  real,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

export const tierEnum = pgEnum("tier", ["free", "pro"]);

export const pipelineStatusEnum = pgEnum("pipeline_status", [
  "pending",
  "running",
  "paused",
  "done",
  "error",
]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  authId: uuid("auth_id").unique(),
  passwordHash: text("password_hash"),
  email: varchar("email", { length: 255 }).notNull().unique(),
  stripeCustomerId: varchar("stripe_customer_id", { length: 255 }),
  stripeSubscriptionId: varchar("stripe_subscription_id", { length: 255 }),
  stripeSubscriptionStatus: varchar("stripe_subscription_status", {
    length: 50,
  })
    .notNull()
    .default("inactive"),
  name: varchar("name", { length: 255 }),
  preferredVoice: varchar("preferred_voice", { length: 30 })
    .notNull()
    .default("adam"),
  tier: tierEnum("tier").notNull().default("free"),
  isAdmin: boolean("is_admin").notNull().default(false),
  streakDays: integer("streak_days").notNull().default(0),
  lastActiveDate: timestamp("last_active_date"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const books = pgTable("books", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  title: text("title").notNull(),
  author: varchar("author", { length: 255 }).notNull(),
  gutenbergUrl: text("gutenberg_url"),
  gutenbergId: varchar("gutenberg_id", { length: 50 }),
  description: text("description"),
  coverImageUrl: text("cover_image_url"),
  rawText: text("raw_text"),
  processingStage: varchar("processing_stage", { length: 100 }),
  status: varchar("status", { length: 50 }).notNull().default("processing"),
  isSleepRated: boolean("is_sleep_rated").notNull().default(false),
  artStyle: text("art_style"),
  voiceId: varchar("voice_id", { length: 255 }),
  totalEpisodes: integer("total_episodes").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const episodes = pgTable("episodes", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  slug: varchar("slug", { length: 255 }).notNull(),
  title: text("title").notNull(),
  episodeNumber: integer("episode_number").notNull(),
  chapterRef: varchar("chapter_ref", { length: 255 }),
  durationSeconds: integer("duration_seconds"),
  // Per-segment durations (for Podcast 2.0 chapters and YouTube chapter markers)
  durationNarrationSecs: integer("duration_narration_secs"),
  durationCommentarySecs: integer("duration_commentary_secs"),
  durationIntroSecs: integer("duration_intro_secs"),
  durationOutroSecs: integer("duration_outro_secs"),
  // Audio URLs
  audioUrlFull: text("audio_url_full"),
  audioUrlNarration: text("audio_url_narration"),
  audioUrlAtmosphere: text("audio_url_atmosphere"),
  audioUrlStandard: text("audio_url_standard"),
  audioUrlEssentials: text("audio_url_essentials"),
  audioUrlHighlights: text("audio_url_highlights"),
  // Transcript & commentary
  transcript: text("transcript"),
  transcriptStandard: text("transcript_standard"),
  transcriptEssentials: text("transcript_essentials"),
  transcriptHighlights: text("transcript_highlights"),
  commentary: text("commentary"),
  // Commentary trust layer — commentary is only served to users once approved.
  //   pending_review (default) | approved | rejected
  commentaryStatus: varchar("commentary_status", { length: 20 })
    .notNull()
    .default("pending_review"),
  // Automated grounding-check verdict:
  //   { grounded: boolean, issues: string[], confidence: number, model, checkedAt }
  commentaryVerification: jsonb("commentary_verification"),
  commentaryReviewedAt: timestamp("commentary_reviewed_at"),
  // Tagging
  sceneMood: varchar("scene_mood", { length: 100 }),
  atmospherePrompt: text("atmosphere_prompt"),
  segmentType: varchar("segment_type", { length: 100 }),
  mustRead: boolean("must_read").notNull().default(false),
  mostQuotedPassages: text("most_quoted_passages"),
  characters: text("characters"),
  // Speaker-annotated transcript (e.g. "[NARRATOR] He spoke. [DARCY] ...")
  speakerTranscript: text("speaker_transcript"),
  // Visual assets
  imageUrl: text("image_url"),
  imagePrompt: text("image_prompt"),
  videoShortUrl: text("video_short_url"),
  // Which TTS provider produced this episode's narration ("elevenlabs" | "edge")
  ttsProvider: varchar("tts_provider", { length: 20 }),
  // Per-chunk transcript cues for interactive transcript: [{startSec, text}]
  transcriptCues: jsonb("transcript_cues"),
  publishedAt: timestamp("published_at"),
  errorMessage: text("error_message"),
  status: varchar("status", { length: 50 }).notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ([
  unique("episodes_book_episode_number_key").on(t.bookId, t.episodeNumber),
]));

export const characterVoices = pgTable("character_voices", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  characterName: text("character_name").notNull(),
  voiceId: varchar("voice_id", { length: 255 }),
  isNarrator: boolean("is_narrator").notNull().default(false),
  /** narrator | guide | character */
  role: varchar("role", { length: 16 }).notNull().default("character"),
  /** F | M | N (casting hint) */
  gender: varchar("gender", { length: 1 }),
  /** child | young | adult | senior (casting hint) */
  ageBand: varchar("age_band", { length: 16 }),
  /** Free-text traits matched against voice tone words. */
  traits: text("traits"),
  linesCount: integer("lines_count").notNull().default(0),
  /** Locked members are never changed by auto-cast. */
  locked: boolean("locked").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ([
  unique("character_voices_book_character_key").on(t.bookId, t.characterName),
]));

export const pipelineJobs = pgTable("pipeline_jobs", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  status: pipelineStatusEnum("status").notNull().default("pending"),
  currentStep: varchar("current_step", { length: 100 }),
  stepsLog: jsonb("steps_log").notNull().default([]),
  totalEpisodes: integer("total_episodes").notNull().default(0),
  episodesDone: integer("episodes_done").notNull().default(0),
  errorMessage: text("error_message"),
  maxChars: integer("max_chars"),
  textOnly: boolean("text_only").notNull().default(false),
  skipCommentary: boolean("skip_commentary").notNull().default(false),
  customInstructions: text("custom_instructions"),
  multiVoice: boolean("multi_voice").notNull().default(false),
  episodeLength: varchar("episode_length", { length: 10 }).notNull().default("long"),
  llmProvider: varchar("llm_provider", { length: 30 }).notNull().default("anthropic"),
  llmModel: varchar("llm_model", { length: 100 }),
  commentaryPrompt: text("commentary_prompt"),
  estimatedCostCents: integer("estimated_cost_cents").notNull().default(0),
  llmTokensUsed: integer("llm_tokens_used").notNull().default(0),
  audioSecondsGenerated: integer("audio_seconds_generated").notNull().default(0),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  progress: many(userProgress),
  notes: many(notes),
  highlights: many(highlights),
  chatThreads: many(chatThreads),
  chatMessages: many(chatMessages),
}));

export const booksRelations = relations(books, ({ many }) => ({
  episodes: many(episodes),
  characterVoices: many(characterVoices),
  userProgress: many(userProgress),
  notes: many(notes),
  highlights: many(highlights),
  chatThreads: many(chatThreads),
  pipelineJobs: many(pipelineJobs),
}));

export const episodesRelations = relations(episodes, ({ one, many }) => ({
  book: one(books, { fields: [episodes.bookId], references: [books.id] }),
  userProgress: many(userProgress),
  notes: many(notes),
  highlights: many(highlights),
  chatThreads: many(chatThreads),
  chatMessages: many(chatMessages),
}));

export const pipelineJobsRelations = relations(pipelineJobs, ({ one }) => ({
  book: one(books, { fields: [pipelineJobs.bookId], references: [books.id] }),
}));

export const characterVoicesRelations = relations(characterVoices, ({ one }) => ({
  book: one(books, { fields: [characterVoices.bookId], references: [books.id] }),
}));

export const userProgress = pgTable("user_progress", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bookId: integer("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  episodeId: integer("episode_id")
    .notNull()
    .references(() => episodes.id, { onDelete: "cascade" }),
  positionSeconds: integer("position_seconds").notNull().default(0),
  completed: boolean("completed").notNull().default(false),
  sleepPosition: integer("sleep_position"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ([
  unique("user_progress_user_book_episode_key").on(t.userId, t.bookId, t.episodeId),
]));

export const notes = pgTable("notes", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bookId: integer("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  episodeId: integer("episode_id")
    .notNull()
    .references(() => episodes.id, { onDelete: "cascade" }),
  positionSeconds: integer("position_seconds").notNull(),
  textSnippet: text("text_snippet"),
  annotation: text("annotation"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const highlights = pgTable("highlights", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bookId: integer("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  episodeId: integer("episode_id")
    .notNull()
    .references(() => episodes.id, { onDelete: "cascade" }),
  positionSeconds: integer("position_seconds").notNull(),
  textSnippet: text("text_snippet").notNull(),
  annotation: text("annotation"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const chatThreads = pgTable("chat_threads", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bookId: integer("book_id").references(() => books.id, { onDelete: "set null" }),
  episodeId: integer("episode_id").references(() => episodes.id, {
    onDelete: "set null",
  }),
  title: varchar("title", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const chatMessages = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  threadId: integer("thread_id")
    .notNull()
    .references(() => chatThreads.id, { onDelete: "cascade" }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  episodeId: integer("episode_id").references(() => episodes.id, {
    onDelete: "set null",
  }),
  role: varchar("role", { length: 20 }).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const userProgressRelations = relations(userProgress, ({ one }) => ({
  user: one(users, { fields: [userProgress.userId], references: [users.id] }),
  book: one(books, { fields: [userProgress.bookId], references: [books.id] }),
  episode: one(episodes, {
    fields: [userProgress.episodeId],
    references: [episodes.id],
  }),
}));

export const notesRelations = relations(notes, ({ one }) => ({
  user: one(users, { fields: [notes.userId], references: [users.id] }),
  book: one(books, { fields: [notes.bookId], references: [books.id] }),
  episode: one(episodes, {
    fields: [notes.episodeId],
    references: [episodes.id],
  }),
}));

export const highlightsRelations = relations(highlights, ({ one }) => ({
  user: one(users, { fields: [highlights.userId], references: [users.id] }),
  book: one(books, { fields: [highlights.bookId], references: [books.id] }),
  episode: one(episodes, {
    fields: [highlights.episodeId],
    references: [episodes.id],
  }),
}));

export const chatThreadsRelations = relations(chatThreads, ({ one, many }) => ({
  user: one(users, { fields: [chatThreads.userId], references: [users.id] }),
  book: one(books, { fields: [chatThreads.bookId], references: [books.id] }),
  episode: one(episodes, {
    fields: [chatThreads.episodeId],
    references: [episodes.id],
  }),
  messages: many(chatMessages),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  thread: one(chatThreads, {
    fields: [chatMessages.threadId],
    references: [chatThreads.id],
  }),
  user: one(users, { fields: [chatMessages.userId], references: [users.id] }),
  episode: one(episodes, {
    fields: [chatMessages.episodeId],
    references: [episodes.id],
  }),
}));

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Book = typeof books.$inferSelect;
export type InsertBook = typeof books.$inferInsert;
export type Episode = typeof episodes.$inferSelect;
export type InsertEpisode = typeof episodes.$inferInsert;
export type PipelineJob = typeof pipelineJobs.$inferSelect;
export type InsertPipelineJob = typeof pipelineJobs.$inferInsert;
export type UserProgress = typeof userProgress.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type Highlight = typeof highlights.$inferSelect;
export type ChatThread = typeof chatThreads.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;

// ---------------------------------------------------------------------------
// Admin-configurable app settings (API keys etc.)
// ---------------------------------------------------------------------------

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type AppSetting = typeof appSettings.$inferSelect;

// ---------------------------------------------------------------------------
// Stripe webhook idempotency
// ---------------------------------------------------------------------------

export const stripeWebhookEvents = pgTable("stripe_webhook_events", {
  eventId: text("event_id").primaryKey(),
  eventType: text("event_type").notNull(),
  processedAt: timestamp("processed_at").notNull().defaultNow(),
});

export type StripeWebhookEvent = typeof stripeWebhookEvents.$inferSelect;

// ---------------------------------------------------------------------------
// Waitlist (landing page signups)
// ---------------------------------------------------------------------------

export const waitlist = pgTable("waitlist", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type WaitlistEntry = typeof waitlist.$inferSelect;

// ---------------------------------------------------------------------------
// Private podcast feed keys (Pro). One active (non-revoked) key per user.
// token_hash = sha256(key) for lookup; token_enc = key encrypted at rest so the
// feed URL can be shown again.
// ---------------------------------------------------------------------------

export const feedTokens = pgTable(
  "feed_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    tokenEnc: text("token_enc").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    revokedAt: timestamp("revoked_at"),
  },
  (t) => ({
    activeUserIdx: uniqueIndex("feed_tokens_active_user_idx")
      .on(t.userId)
      .where(sql`${t.revokedAt} IS NULL`),
  })
);


// ---------------------------------------------------------------------------
// TTS render queue: one row per text chunk of an episode's narration or
// commentary. Rendering is checkpointed per chunk so a quota pause, crash or
// retry never re-renders (re-pays for) a chunk that is already done.
// ---------------------------------------------------------------------------

export const ttsChunks = pgTable(
  "tts_chunks",
  {
    id: serial("id").primaryKey(),
    episodeId: integer("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 16 }).notNull(), // narration | commentary
    idx: integer("idx").notNull(),
    text: text("text").notNull(),
    /** sha256(voice + "\n" + text): a changed hash means the chunk must re-render. */
    textHash: varchar("text_hash", { length: 64 }).notNull(),
    voice: varchar("voice", { length: 60 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("pending"), // pending | done | failed
    /** The provider that ACTUALLY produced the audio (fallback honesty). */
    provider: varchar("provider", { length: 20 }),
    storageKey: text("storage_key"),
    durationSecs: real("duration_secs"),
    costCents: real("cost_cents"),
    /** Incremented BEFORE each synthesis call so a crash can't hide spend. */
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    episodeChunkUnique: unique("tts_chunks_episode_kind_idx").on(t.episodeId, t.kind, t.idx),
  })
);

export type TtsChunk = typeof ttsChunks.$inferSelect;
