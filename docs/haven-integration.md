# Haven integration — public catalog API

Strata exposes a small, stable, public catalog so Haven can render an
**"Audiobooks — brought to you by Strata"** section in its Library tab
(Haven issue #217).

## Principles

- **Plain HTTPS JSON + MP3 streams.** No SDK, no cookies. All endpoints send
  permissive CORS headers (`Access-Control-Allow-Origin: *`) and answer
  `OPTIONS` preflight — safe because they are read-only and unauthenticated.
- **The paywall is server-side.** This catalog only advertises audio URLs and
  an `isFree` flag; the stream endpoint decides who gets bytes. Free-preview
  episodes (the first 3 of a book) stream to anyone; Pro episodes return `401`
  and Haven should deep-link to `upgradeUrl`.
- **Stable ids.** Each episode's `id` is also its `chapterId`, shared between
  the audio and text editions, so Haven's stores can key on it and line up
  read-along.
- **Versioned + additive.** Every payload carries `version`; only public,
  non-Pro fields are exposed.

## Endpoints

### `GET /api/haven/catalog`
Books that have at least one published episode.

```json
{
  "version": "1",
  "books": [
    {
      "slug": "the-brothers-karamazov",
      "title": "The Brothers Karamazov",
      "author": "Fyodor Dostoevsky",
      "description": "…",
      "coverImageUrl": "https://…",
      "episodeCount": 12,
      "totalDurationSeconds": 18240
    }
  ]
}
```

### `GET /api/haven/catalog/{slug}`
One book with its published episodes.

```json
{
  "version": "1",
  "slug": "the-brothers-karamazov",
  "title": "The Brothers Karamazov",
  "author": "Fyodor Dostoevsky",
  "description": "…",
  "coverImageUrl": "https://…",
  "episodeCount": 12,
  "totalDurationSeconds": 18240,
  "hasText": true,
  "textUrl": "https://strata.app/api/haven/catalog/the-brothers-karamazov/text",
  "upgradeUrl": "https://strata.app/app/library/5?upgrade=1",
  "episodes": [
    {
      "id": 101,
      "chapterId": 101,
      "slug": "ep-1",
      "episodeNumber": 1,
      "title": "A Nice Little Family",
      "durationSeconds": 1520,
      "imageUrl": "https://…",
      "publishedAt": "2026-06-01T00:00:00.000Z",
      "audioUrl": "https://strata.app/api/episodes/101/audio?variant=full",
      "isFree": true
    }
  ]
}
```

`audioUrl` is an absolute, tier-checked stream URL. Supabase/R2 drivers 302 it
to a short-lived signed URL; it supports HTTP `Range` for seeking. For episodes
with `isFree: false`, an unauthenticated request returns `401` — send the user
to `upgradeUrl`.

### `GET /api/haven/catalog/{slug}/text`
The chaptered text edition for read-along. `chapterId` matches the audio
episode `id`, so read + listen line up at chapter granularity (paragraph-level
sync is a future addition). Only the public-domain transcript is exposed —
never commentary.

```json
{
  "version": "1",
  "slug": "the-brothers-karamazov",
  "title": "The Brothers Karamazov",
  "author": "Fyodor Dostoevsky",
  "chapters": [
    { "chapterId": 101, "episodeNumber": 1, "title": "A Nice Little Family", "text": "…" }
  ]
}
```

## Notes for the Haven client

- Key play-history / resume / playlists on `episode.id` (`= chapterId`).
- Durations are in seconds; `publishedAt` is ISO-8601 (or `null`).
- Poll the catalog (it's cached ~5 min); a book flips from absent to present
  once its first episode is published — no contract change.
