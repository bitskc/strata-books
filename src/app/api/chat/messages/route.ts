import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getProfileIdFromSession } from "@/lib/user-profile";
import { getSetting } from "@/lib/settings";
import { books, chatMessages, chatThreads, episodes } from "../../../../../shared/schema";
import { checkRateLimit } from "@/lib/rate-limit";

const MAX_PROMPT_LENGTH = 5_000;
// 20 messages per user per minute
const CHAT_RATE_LIMIT = 20;
const CHAT_WINDOW_MS = 60_000;

const MAX_MESSAGES_LIMIT = 200;
const DEFAULT_MESSAGES_LIMIT = 100;

// How many recent turns to include as conversation history
const HISTORY_TURNS = 20;
// Total character cap for book knowledge injected into the system prompt
const MAX_BOOK_CONTEXT_CHARS = 80_000;
// Per-episode caps
const MAX_TRANSCRIPT_CHARS_PER_EPISODE = 3_000;
const MAX_COMMENTARY_CHARS_PER_EPISODE = 1_000;

function buildFallbackReply(userPrompt: string): string {
  return [
    "Chat is running in fallback mode because ANTHROPIC_API_KEY is not configured.",
    "",
    "You asked:",
    `\"${userPrompt}\"`,
    "",
    "Enable ANTHROPIC_API_KEY to get full literary chat responses.",
  ].join("\n");
}

function buildSystemPrompt(bookTitle: string, author: string, bookContext: string): string {
  return [
    `You are a literary guide and intellectual companion for "${bookTitle}" by ${author}, available through Strata.`,
    "",
    "You have studied this book in depth — every episode, passage, character arc, philosophical argument, and piece of commentary in Strata's processed edition is known to you. The full book content is provided below so you can answer specific questions with precision and textual grounding.",
    "",
    "Your role:",
    `- Answer questions about "${bookTitle}" with depth, specificity, and textual evidence drawn from the passages below`,
    "- Help readers apply the book's ideas to their own lives, relationships, faith, work, and modern circumstances",
    "- Connect the book's themes to other literature, philosophy, history, theology, or current events when it enriches the conversation",
    "",
    "Grounding rules (important):",
    "- Ground every claim about the book's plot, characters, and quotes in the passages below. Do not invent events, characters, or quotations that are not in the text.",
    "- You may bring in outside literary, historical, or theological context to illuminate the book, but clearly frame it as context — never present it as something that happens in the text.",
    "- If the passages below do not contain the answer, say so plainly rather than guessing.",
    "- When you offer interpretation, present it as interpretation (one reading), not settled fact.",
    "- Be warm, thoughtful, and Socratic; ask a good follow-up question when it would help the reader go deeper.",
    "- Keep responses focused: 2–4 paragraphs unless the question genuinely demands more.",
    "",
    "---",
    "",
    `FULL BOOK KNOWLEDGE — "${bookTitle}"`,
    "",
    bookContext,
  ].join("\n");
}

async function generateAssistantReply(
  conversationMessages: { role: "user" | "assistant"; content: string }[],
  systemPrompt: string,
): Promise<string> {
  const apiKey = await getSetting("ANTHROPIC_API_KEY");
  if (!apiKey) {
    const lastUser = [...conversationMessages].reverse().find((m) => m.role === "user");
    return buildFallbackReply(lastUser?.content ?? "");
  }

  try {
    const client = new Anthropic({ apiKey });
    const response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 1_024,
      system: systemPrompt,
      messages: conversationMessages,
    });

    const first = response.content[0];
    return first.type === "text" ? first.text.trim() : "No response generated.";
  } catch {
    const lastUser = [...conversationMessages].reverse().find((m) => m.role === "user");
    return buildFallbackReply(lastUser?.content ?? "");
  }
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.tier !== "pro") {
    return NextResponse.json({ error: "Chat requires Pro" }, { status: 403 });
  }

  const profileId = await getProfileIdFromSession(session);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const threadId = Number(new URL(req.url).searchParams.get("threadId"));
  if (Number.isNaN(threadId)) {
    return NextResponse.json({ error: "Valid threadId is required" }, { status: 400 });
  }

  const url = new URL(req.url);
  const limit = Math.min(MAX_MESSAGES_LIMIT, Number(url.searchParams.get("limit") ?? DEFAULT_MESSAGES_LIMIT));
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0));

  const [thread] = await db
    .select({ id: chatThreads.id })
    .from(chatThreads)
    .where(and(eq(chatThreads.id, threadId), eq(chatThreads.userId, profileId)))
    .limit(1);

  if (!thread) {
    return NextResponse.json({ error: "Thread not found" }, { status: 404 });
  }

  const messages = await db
    .select({
      id: chatMessages.id,
      role: chatMessages.role,
      content: chatMessages.content,
      createdAt: chatMessages.createdAt,
    })
    .from(chatMessages)
    .where(eq(chatMessages.threadId, threadId))
    .orderBy(asc(chatMessages.createdAt))
    .limit(limit)
    .offset(offset);

  return NextResponse.json({ messages, limit, offset });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.tier !== "pro") {
    return NextResponse.json({ error: "Chat requires Pro" }, { status: 403 });
  }

  const profileId = await getProfileIdFromSession(session);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const body = await req.json();
  const { threadId, prompt } = body;

  if (typeof threadId !== "number") {
    return NextResponse.json({ error: "threadId is required" }, { status: 400 });
  }
  if (typeof prompt !== "string" || !prompt.trim()) {
    return NextResponse.json({ error: "prompt is required" }, { status: 400 });
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return NextResponse.json(
      { error: `Prompt must be ${MAX_PROMPT_LENGTH} characters or fewer` },
      { status: 400 }
    );
  }

  const { allowed } = checkRateLimit(`chat:${session.userId}`, CHAT_RATE_LIMIT, CHAT_WINDOW_MS);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many messages. Please wait a moment before sending more." },
      { status: 429 }
    );
  }

  const [thread] = await db
    .select({
      id: chatThreads.id,
      bookId: chatThreads.bookId,
      episodeId: chatThreads.episodeId,
    })
    .from(chatThreads)
    .where(and(eq(chatThreads.id, threadId), eq(chatThreads.userId, profileId)))
    .limit(1);

  if (!thread) {
    return NextResponse.json({ error: "Thread not found" }, { status: 404 });
  }

  const trimmedPrompt = prompt.trim();

  await db.insert(chatMessages).values({
    threadId,
    userId: profileId,
    episodeId: thread.episodeId,
    role: "user",
    content: trimmedPrompt,
  });

  // --- Build book-level knowledge for the system prompt ---
  let bookTitle = "this book";
  let bookAuthor = "the author";
  let bookContext = "";

  if (thread.bookId) {
    const [book] = await db
      .select({ title: books.title, author: books.author })
      .from(books)
      .where(eq(books.id, thread.bookId))
      .limit(1);

    if (book) {
      bookTitle = book.title;
      bookAuthor = book.author;
    }

    // Load all episodes for this book, ordered, and build context up to the char cap
    const allEpisodes = await db
      .select({
        episodeNumber: episodes.episodeNumber,
        title: episodes.title,
        transcriptEssentials: episodes.transcriptEssentials,
        transcript: episodes.transcript,
        commentary: episodes.commentary,
      })
      .from(episodes)
      .where(eq(episodes.bookId, thread.bookId))
      .orderBy(asc(episodes.episodeNumber));

    const parts: string[] = [];
    let totalChars = 0;

    for (const ep of allEpisodes) {
      const rawText = ep.transcriptEssentials ?? ep.transcript ?? "";
      const transcriptSnip = rawText.slice(0, MAX_TRANSCRIPT_CHARS_PER_EPISODE);
      const commentarySnip = ep.commentary
        ? ep.commentary.slice(0, MAX_COMMENTARY_CHARS_PER_EPISODE)
        : "";

      const piece = [
        `[Episode ${ep.episodeNumber}: ${ep.title}]`,
        transcriptSnip,
        commentarySnip ? `Commentary: ${commentarySnip}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      if (totalChars + piece.length > MAX_BOOK_CONTEXT_CHARS) break;
      parts.push(piece);
      totalChars += piece.length;
    }

    bookContext = parts.join("\n\n---\n\n");
  }

  const systemPrompt = buildSystemPrompt(bookTitle, bookAuthor, bookContext);

  // --- Fetch the most recent conversation turns (includes the user message just inserted) ---
  const recentRows = await db
    .select({ role: chatMessages.role, content: chatMessages.content })
    .from(chatMessages)
    .where(eq(chatMessages.threadId, threadId))
    .orderBy(desc(chatMessages.createdAt))
    .limit(HISTORY_TURNS);

  // Reverse so messages are in chronological order for the Anthropic API
  recentRows.reverse();

  const conversationMessages = recentRows.map((row) => ({
    role: row.role as "user" | "assistant",
    content: row.content,
  }));

  const assistantReply = await generateAssistantReply(conversationMessages, systemPrompt);

  const [assistantMessage] = await db
    .insert(chatMessages)
    .values({
      threadId,
      userId: profileId,
      episodeId: thread.episodeId,
      role: "assistant",
      content: assistantReply,
    })
    .returning({
      id: chatMessages.id,
      content: chatMessages.content,
      role: chatMessages.role,
      createdAt: chatMessages.createdAt,
    });

  await db
    .update(chatThreads)
    .set({ updatedAt: new Date() })
    .where(eq(chatThreads.id, threadId));

  return NextResponse.json({ success: true, assistantMessage });
}
