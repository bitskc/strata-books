---
name: Duplicate book/player route trees + split palette
description: Strata has two parallel book+player route generations; the one documented as canonical is actually orphaned, and they use different color palettes.
---

## The trap
There are TWO parallel book-detail + player implementations. Don't assume the documented one is live.

- **LIVE flow** (linked from `/app/library`, `AppNav`, notes, highlights):
  `/app/library/[bookId]` → `/app/library/[bookId]/episodes/[episodeId]`.
  The player here (~1300 lines) is the complete one: note + highlight creation
  (POST `/api/notes`, `/api/highlights`), media-session, sleep/focus modes, error states.
- **ORPHANED dead code** (only link to each other; nothing in live nav reaches them):
  `/app/books/[slug]` + `/app/listen/[bookSlug]/[episodeSlug]`.
  This `/listen` player is the SIMPLER/older one and lacks note/highlight creation.

**Why it matters:** `replit.md` and the Task #3 spec both describe the orphaned `/app/listen`
player as canonical — misleading. An explore subagent reviewing "the player" will likely read
the orphaned file and report features as missing that the live player actually has. Verify which
route is linked (grep for `href`/`router.push`) before reviewing or editing.

## Split color palette (visible UX inconsistency)
The two generations were built with different palettes:
- LIVE `[bookId]` book detail + player use OFF-BRAND hex: `#C9A84C` (amber), `#0F0B08`/`#1A1410`/`#15100C` (obsidian), `#8B7D6B` (muted), `#F5F0E8` (text), `#2C1810` (border), `#7AA37A` (sage).
- Landing page + library list + account + nav + the ORPHANED routes use the DESIGN SYSTEM hex: `#D4933A`, `#111010`/`#1C1917`/`#252220`, `#9E968C`, `#EDE8E0`, `#2F2B27`, `#7A9E8A`.
Result: entering a book/player shows a subtle palette shift. Only the landing page uses Tailwind
design tokens (`obsidian`, `amber`, `stone`); every interior page hardcodes hex, so `tailwind.config.ts`
tokens don't actually enforce consistency.

**How to apply:** A palette/token unification is a real (non-trivial) task, not low-hanging fruit —
and authed pages can't be screenshotted here (the screenshot browser carries no session), so visual
changes to the player can't be verified in-tool. Flag for the user; don't blind-migrate.
