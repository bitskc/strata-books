# Task 09 — Admin Settings & API Key Management

**Status:** ⏳ Pending
**Depends on:** Task #11 (Staged Pipeline Architecture)

## What & Why
Add a Settings page to the admin interface where the admin can choose which AI provider powers the pipeline (Claude or Gemini) and manage all API keys directly in the UI — without needing environment variables. This removes the cost dependency on Claude and gives full runtime control.

## Done looks like
- A "Settings" link appears in the admin navigation bar
- Settings page has an AI Provider dropdown (Claude or Gemini) for segmentation/abridgment and commentary roles
- API Keys section with masked input fields for Anthropic, Google Gemini, and ElevenLabs
- Saving settings persists immediately with success/error indicator
- Pipeline runner reads AI provider and API keys from the database at the start of each stage call, falling back to environment variables if not set
- Gemini integration works end-to-end when a Gemini key is saved and Gemini is selected

## Out of scope
- Per-book AI provider overrides (setting is global)
- Key rotation history or audit logs
- Any non-admin user access to settings

## Tasks
1. **Settings database table** — Key-value store (`settings` table). API key values encrypted with AES-256 (using `JWT_SECRET` as encryption key). Keys: `ai_provider_fast`, `ai_provider_quality`, `api_key_anthropic`, `api_key_gemini`, `api_key_elevenlabs`, `voices_cache`. Masked display values derived at read time. Keys never returned in plaintext via any API response
2. **Settings API routes** — Read/write endpoints (admin-only). API key values always returned masked for display
3. **Gemini pipeline adapter** — `src/lib/pipeline/gemini.ts` mirroring Claude adapter function signatures for segmentation, commentary, abridgment
4. **Dynamic provider selection in runner** — Load configured AI provider and keys from settings table at each stage call. Decrypt in memory, use, discard. Env var fallback if no DB setting
5. **Admin Settings UI** — `/admin/settings` with AI Provider selector and API key fields. "Settings" link in admin nav

## Relevant files
- `src/app/admin/layout.tsx`
- `src/app/admin/settings/page.tsx` (to be created)
- `src/app/admin/pipeline/page.tsx`
- `src/lib/pipeline/claude.ts`
- `src/lib/pipeline/gemini.ts` (to be created)
- `src/lib/pipeline/runner.ts`
- `src/lib/pipeline/elevenlabs.ts`
- `shared/schema.ts`
