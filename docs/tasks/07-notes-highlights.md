# Task 07 — Notes, Highlights & Must Read

**Status:** ⏳ Pending

## What & Why
Let users annotate their listening experience with timestamped highlights and notes, and surface Must Read passages so listeners never miss the landmark moments of a book.

## Done looks like
- During playback, a user can tap/click "Highlight" to mark the current timestamp
- Users can add a typed note to any highlight
- The notes panel lists all highlights for a book with timestamp, text snippet, and annotation
- Must Read passages are visually badged in the episode list and player progress bar
- Most Quoted passages are surfaced in a dedicated tab on the book page
- Users can export their notes as a Markdown file or plain-text email digest
- All notes sync to the database and appear across devices

## Out of scope
- Voice-to-text annotation
- Notion/Obsidian export (future)
- PDF export (future)
- Shareable quote cards (future)

## Tasks
1. **Notes data model** — Capture user ID, book ID, episode ID, timestamp (seconds), highlighted text snippet, typed annotation in the `notes` table
2. **Highlight & note UI in player** — "Highlight" button saves current timestamp; small note input popover for optional annotation
3. **Notes panel** — Slide-out panel listing all highlights sorted by episode and timestamp, with edit/delete
4. **Must Read & Most Quoted UI** — Must Read badges on episodes, pulsing marker on player progress bar, "Most Quoted" tab on book page
5. **Export** — "Export Notes" button generates Markdown file; option to send email digest

## Relevant files
- `shared/schema.ts` (`notes` table)
- `src/app/api/notes/route.ts` (to be created)
- `src/components/player/` (highlights UI)
- `src/app/app/listen/` (player integration)
