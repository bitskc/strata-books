# Strata — Task Plans

**Domain:** `stratabooks.app`
**App subdomain:** `app.stratabooks.app`
**Environment variable:** `NEXT_PUBLIC_ROOT_DOMAIN=stratabooks.app`

---

## Build Order

```
#15  Routing & Navigation Fixes   — independent, no dependencies
#11  Staged Pipeline Architecture  — independent, foundation for admin tasks
#14  Multi-Source Book Ingest     — depends on #11
#09  Admin Settings & API Keys    — depends on #11
#12  Book Library & Metadata      — depends on #11, #09
#13  Episode Content Editor       — depends on #12
     Distribution & Publishing    — depends on #12, #13
#03  Episode Player               — depends on #01 (auth)
#04  Stripe Subscriptions         — depends on #01 (auth)
#05  AI Book Chat                 — depends on #03
```

---

## Task Index

| # | Title | File | Status |
|---|-------|------|--------|
| 01 | Database & Authentication | [01-database-auth.md](01-database-auth.md) | ✅ Complete |
| 02 | Automated Content Pipeline | [02-content-pipeline.md](02-content-pipeline.md) | ✅ Complete |
| 03 | Episode Player | [03-episode-player.md](03-episode-player.md) | 🔄 In Progress |
| 04 | Stripe Subscriptions | [04-stripe-subscriptions.md](04-stripe-subscriptions.md) | ⏳ Pending |
| 05 | AI Book Chat | [05-ai-book-chat.md](05-ai-book-chat.md) | ⏳ Pending |
| 06 | Admin Processing Portal | [06-admin-portal.md](06-admin-portal.md) | ⏳ Pending |
| 07 | Notes, Highlights & Must Read | [07-notes-highlights.md](07-notes-highlights.md) | ⏳ Pending |
| 09 | Admin Settings & API Key Management | [09-admin-settings.md](09-admin-settings.md) | ⏳ Pending |
| 10 | Commentary Guidance & Review | [10-commentary-review.md](10-commentary-review.md) | ⏳ Pending |
| 11 | Staged Manual Pipeline Architecture | [11-staged-pipeline.md](11-staged-pipeline.md) | ⏳ Pending |
| 12 | Book Library & Metadata Editor | [12-book-library.md](12-book-library.md) | ⏳ Pending |
| 13 | Episode Content & Regeneration Editor | [13-episode-editor.md](13-episode-editor.md) | ⏳ Pending |
| 14 | Multi-Source Book Ingest & File Upload | [14-multi-source-ingest.md](14-multi-source-ingest.md) | ⏳ Pending |
| 15 | Routing, Navigation & Domain Fixes | [15-routing-fixes.md](15-routing-fixes.md) | ⏳ Pending |
| 16 | Distribution & Publishing Controls | [16-distribution-publishing.md](16-distribution-publishing.md) | ⏳ Pending |

---

## Tech Stack Notes

- **Framework:** Next.js 14 (App Router), TypeScript, Tailwind CSS
- **Database:** PostgreSQL via Replit (Drizzle ORM) — NOT Supabase
- **Auth:** Custom JWT + bcrypt (not Supabase Auth)
- **AI:** Anthropic Claude (`claude-haiku-4-5`, `claude-sonnet-4-5`)
- **TTS/SFX:** ElevenLabs (TTS + Sound Effects API)
- **Audio mixing:** FFmpeg (via `fluent-ffmpeg`)
- **Secrets:** `JWT_SECRET`, `ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY` in Replit Secrets

---

## Key Implementation Decisions

- **No Supabase** — user switched to custom JWT/Drizzle/PostgreSQL after Task #1
- **Audio storage:** `/public/audio/book-{id}/episode-{id}/` served statically
- **Pipeline:** fire-and-forget via `setImmediate()`, not a job queue
- **ElevenLabs TTS limit:** 9,500 chars per request — long transcripts are chunked
- **Claude segmentation:** returns metadata only (no transcript in JSON) to avoid token overflow
- **Default pipeline scope:** 50,000 chars (~2 chapters) to protect API credits
