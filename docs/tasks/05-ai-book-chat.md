# Task 05 — AI Book Chat

**Status:** ⏳ Pending

## What & Why
Give users a book-specific AI assistant that can answer questions grounded in the actual processed text and commentary — not a generic chatbot. Core Pro differentiator that keeps users engaged.

## Done looks like
- Pro users see a chat panel or button on any book/episode page
- Questions like "What does Alyosha believe vs Ivan?" or "Explain the Grand Inquisitor scene" return accurate, grounded answers
- Responses cite specific passages or episodes from the book
- Answers are clearly scoped to the book — the AI declines off-topic questions
- Chat history is persisted per book per user
- Free users see a locked chat UI with an upgrade prompt

## Out of scope
- Cross-book chat (future)
- Voice-input questions
- Sharing chat transcripts

## Tasks
1. **RAG pipeline setup** — Chunk episode text and commentary, generate embeddings, store in `pgvector` table for similarity search
2. **Chat API endpoint** — `/api/chat/[bookSlug]`: retrieve top-k chunks via vector search, send as context to Claude
3. **Chat UI** — Slide-out panel with message thread, input box, send button, loading state, source citations
4. **Chat history persistence** — Save and load messages per user per book
5. **Free tier gate** — Locked/blurred chat UI with upgrade prompt for Free users

## Relevant files
- `src/app/api/chat/[bookSlug]/route.ts` (to be created)
- `src/components/chat/` (to be created)
- `shared/schema.ts`
- `src/lib/pipeline/claude.ts`
