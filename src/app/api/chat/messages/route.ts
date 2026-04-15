import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { chatMessages, chatThreads, episodes, users } from "../../../../../shared/schema";
import { checkRateLimit } from "@/lib/rate-limit";

const MAX_PROMPT_LENGTH = 5_000;
// 20 messages per user per minute
const CHAT_RATE_LIMIT = 20;
const CHAT_WINDOW_MS = 60_000;

const MAX_MESSAGES_LIMIT = 200;
const DEFAULT_MESSAGES_LIMIT = 100;

async function getProfileId(authUserId: string): Promise<number | null> {
  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, authUserId))
    .limit(1);

  return profile?.id ?? null;
}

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

async function generateAssistantReply(prompt: string, context?: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return buildFallbackReply(prompt);
  }

  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 800,
    messages: [
      {
        role: "user",
        content: context
          ? `Episode context:\n${context}\n\nUser question: ${prompt}`
          : prompt,
      },
    ],
  });

  const first = response.content[0];
  return first.type === "text" ? first.text.trim() : "No response generated.";
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.tier !== "pro") {
    return NextResponse.json({ error: "Chat requires Pro" }, { status: 403 });
  }

  const profileId = await getProfileId(session.userId);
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

  const profileId = await getProfileId(session.userId);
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

  let episodeContext = "";
  if (thread.episodeId) {
    const [episode] = await db
      .select({
        title: episodes.title,
        transcriptEssentials: episodes.transcriptEssentials,
        commentary: episodes.commentary,
      })
      .from(episodes)
      .where(eq(episodes.id, thread.episodeId))
      .limit(1);

    if (episode) {
      episodeContext = [
        `Episode: ${episode.title}`,
        episode.transcriptEssentials
          ? `Essentials:\n${episode.transcriptEssentials.slice(0, 2000)}`
          : "",
        episode.commentary
          ? `Commentary:\n${episode.commentary.slice(0, 1000)}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");
    }
  }

  const assistantReply = await generateAssistantReply(trimmedPrompt, episodeContext);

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
