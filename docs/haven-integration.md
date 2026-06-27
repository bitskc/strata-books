# Haven Integration — Public Catalog API

Strata produces early-church public-domain audiobooks; the [Haven](https://github.com/bitskc/haven)
app consumes and plays them. This doc is the **shared contract** between the two
apps. The same contract is mirrored in Haven's repo (`docs/strata-integration.md`).

## Producer / consumer model

- **Strata (producer):** ingests a public-domain text (Project Gutenberg / CCEL)
  → segments + narrates via the pipeline → stores episodes whose audio lives at
  **public** Supabase Storage URLs (`episodes.audioUrlFull`).
- **Haven (consumer):** fetches the JSON catalog below and plays the audio URLs.
  No auth, no Strata account required.

## Endpoints

All responses are public, send `Access-Control-Allow-Origin: *`, and are
CDN-cacheable (`s-maxage=300, stale-while-revalidate=86400`).

### `GET /api/haven/catalog`

Collection summary (no episodes).

```json
{
  "version": "1",
  "collection": "early-church",
  "generatedAt": "2026-06-27T00:00:00.000Z",
  "works": [
    {
      "slug": "didache",
      "title": "The Didache",
      "author": "Anonymous (Teaching of the Twelve Apostles)",
      "era": "Apostolic Fathers (1st–2nd c.)",
      "description": "The earliest known Christian catechism…",
      "coverImageUrl": null,
      "status": "coming_soon",
      "totalEpisodes": 0,
      "totalDurationSeconds": 0
    }
  ]
}
```

### `GET /api/haven/catalog/[slug]`

One work with its playable episodes. `404` for an unknown slug.

```json
{
  "version": "1",
  "slug": "didache",
  "title": "The Didache",
  "author": "Anonymous (Teaching of the Twelve Apostles)",
  "era": "Apostolic Fathers (1st–2nd c.)",
  "description": "…",
  "coverImageUrl": null,
  "status": "ready",
  "totalEpisodes": 3,
  "totalDurationSeconds": 1800,
  "episodes": [
    {
      "slug": "didache-1",
      "episodeNumber": 1,
      "title": "Chapters 1–6: The Two Ways",
      "audioUrl": "https://<supabase-storage>/.../full.mp3",
      "durationSeconds": 600,
      "transcript": "…"
    }
  ]
}
```

## Semantics

- **`status`** — `"ready"` once the pipeline has produced at least one episode
  with a playable `audioUrl`; otherwise `"coming_soon"` (episodes empty). Haven
  can show "Coming soon" cards for the latter. A work flips to `ready`
  automatically as the pipeline runs — no contract change.
- **`version`** — bump only on breaking changes; new fields are added additively.
- Only public fields are exposed. Pro/internal data (atmosphere tracks,
  abridgments, commentary internals, raw pipeline state) is intentionally omitted.

## How it's built

- Contract + shaping: `src/lib/haven-catalog.ts`
- Routes: `src/app/api/haven/catalog/route.ts`, `.../[slug]/route.ts`
- Collection membership: `books.collection = 'early-church'`
  (migration `supabase/migrations/030_books_collection.sql`)
- Seed metadata + source texts: `src/lib/seed/early-church.ts`

Before any audio exists, the catalog renders from the seed list (all
`coming_soon`), so Haven is never blocked on Strata being deployed.

## Producing real audio

Tag the book with `collection = 'early-church'` and run the existing pipeline
(`POST /api/pipeline/trigger`) against the work's `sourceUrl` from the seed list.
As episodes gain `audioUrlFull`, they appear in the catalog automatically.
