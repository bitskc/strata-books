# Strata — Premium End-User UX Review (2026-07-07)

Walked the full product against a local build (seeded flagship book + a real Pro
account + a fresh free account), driving every surface in a browser: landing →
signup/signin → library → book detail → player (transport, transcript sync,
commentary, depth/voice/sleep/speed/mix sheet, focus/sleep, note+highlight
capture) → mini-player persistence → chat → account/billing → notes/highlights →
podcast feed. Paywall was probed at the HTTP layer for both tiers.

**Method note:** findings are from observed behaviour, not code reading. Audio
duration mismatches in screenshots are a seed artifact (metadata vs. real file
length) and are excluded except where the UI surfaces the contradiction.

---

## What is genuinely excellent (don't regress these)

- **Paywall enforcement is airtight.** Anonymous requests to a Pro episode's
  audio return `401`; free-preview episodes return `206` to anyone; a Pro
  session streams every variant. The business model is actually enforced.
- **The player is a real product.** Time-synced transcript with the active line
  highlighted, a commentary panel that carries its trust disclaimer inline,
  and quick note / quick highlight capture that records the current playback
  position — and saved notes genuinely persist to `/app/notes`.
- **Mini-player persists** across client-side navigation (confirmed: play an
  episode, click a nav link, the mini-player stays docked and playing).
- **The listening-options sheet is beautifully designed** — depth, narration
  voice, sleep timer, speed, and a Narration/Atmosphere mix slider in one sheet.
- Streak + badges, sleep-rated tagging, account stats, and **zero console
  errors** across the entire walkthrough.

---

## Findings — prioritized from a paying user's point of view

### Tier 1 — Premium promises that silently don't work

These are the most damaging, because the user paid for them and the UI presents
them as available.

**P1. The paywall moment is a dead-end error, not an upgrade offer.**
A free (or logged-out) user who opens a Pro episode sees a card that reads
**"Couldn't load this episode — This episode requires Pro."** There is **no
subscribe button, no free-trial CTA, no preview of what's behind the wall, and
no episode context** (title/art). This is the single highest-intent conversion
moment in the whole funnel, and today it's a wall that reads like a bug.
- *Fix:* replace with an upgrade card — keep the episode title/art, show the
  three-layer value + price ("$5.99/mo, first 3 episodes free"), and a primary
  **Start free trial → checkout** button. Reframe the copy away from "Couldn't
  load" (which reads as a failure, not an invitation).
- *New — not yet tracked.*

**P2. "Dynamic Abridgment" depth selector is ~75% inert for audio.**
The landing page sells four depth profiles (Full / Standard / Essentials /
Highlights) as a Pro feature. In the player's depth sheet, the three abridged
options are each subtitled **"Text only for now."** Selecting *Essentials* did
**not** change playback — audio stayed on `variant=full`, and the
`?variant=essentials` endpoint returns `404` (no abridged audio exists).
- *Fix:* this is issue **#55** (abridged audio never rendered — recommend the
  FFmpeg cut-list approach). Until it ships, don't present four peer options
  where three are inert: label them as a **text-only reading view** distinct
  from audio depth, or mark them **"Coming soon"** and don't let them alter the
  player. A paying user picking "Essentials" and getting full-length audio with
  no signal feels broken.
- *Tracked: #55 (confirmed live here).*

**P3. Narration-voice selection is decorative.**
Both the player's voice picker and the account "Voice" section (labelled "for
upcoming personalized audio features") let a Pro user pick Adam / Rachel /
Bella, but the selection does **not** change the narration audio — everyone
hears the rendered voice. A user who chooses "Bella" and still hears "Adam"
concludes the product is broken.
- *Fix:* either wire voice to real per-voice renders (expensive — coordinate
  with the TTS cost work in #40), or make it honestly a stored **preference**
  with a "applies to future books" note and remove it from the in-player
  controls where it implies live effect.
- *New — not yet tracked.*

**P4. "Book requests" is sold on the pricing card but doesn't exist.**
The Pro column lists "Book requests"; there is no such feature.
- *Tracked: #53.*

### Tier 2 — Billing & account gaps

**P5. No way to manage or cancel a subscription.**
The account page shows "Pro · Active" but has **no** link to a Stripe billing
portal, no "update card," and no "cancel." A paying customer must be able to
self-serve cancellation/updates — it's both a trust expectation and, in many
jurisdictions, a compliance one.
- *Fix:* add "Manage subscription" → Stripe Customer Portal session (the
  checkout plumbing already exists; this is the portal counterpart).
- *New — not yet tracked.*

### Tier 3 — Polish that separates "good" from "premium"

**P6. Cover art is broken/clipped everywhere.**
With no cover image, the typographic fallback **clips long titles** — the
library card shows "The Brothers Karamazo", the mini-player shows "rothe…ama".
It appears on the library card, book detail, player artwork, and mini-player.
- *Fix:* make the fallback fit-to-box (scale/wrap the title) so it never clips,
  and commission/generate real cover art for the flagship (the Imagen house
  style from #32 already exists for episode art — extend it to covers).

**P7. The library home feels thin on desktop.**
It's a single narrow column with ~60% of the viewport empty, and no
"Continue listening / Today's episode" hero surfaced for a returning user.
For the primary home screen of a premium app it reads sparse.
- *Fix:* widen/organize the layout, and surface a continue-listening hero +
  "up next" when the user has progress.

**P8. Chat makes you do setup before you can ask anything.**
You must choose a book, type a **thread title**, and click "Create thread"
before the message box enables ("Create/select a thread first"). Premium
expectation is "just ask."
- *Fix:* auto-create a thread on first send (infer the book from context / last
  played), make the title optional/auto-generated from the first question.

**P9. Minor redundancy & polish.**
- "Most quoted" appears both as a book-detail tab and a player sidebar block.
- Library card shows both "Start with" and "Latest ready" pointing at the same
  episode — collapse when identical.
- A stray "1" superscript renders after "Library" in the logged-out landing nav.
- The player shows the DB `duration` ("6 min") while the scrubber uses the real
  audio length; set `duration_seconds` from the measured file so the two never
  contradict.

---

## Suggested triage

- **Ship before/at launch:** P1 (upgrade card), P5 (manage subscription) — these
  are conversion and billing-integrity blockers for a paid product.
- **Honesty pass now, real feature later:** P2 and P3 — stop presenting inert
  controls as live; the real implementations are larger (#55, #40).
- **Polish sprint:** P6–P9.

P1, P3, P5 are not yet tracked as GitHub issues; P2→#55, P4→#53. (GitHub was
disconnected during this review — file the three new ones when it reconnects.)
