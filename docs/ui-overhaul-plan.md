# Strata — UI Overhaul Plan
**Brand Direction: B — Stratum**
*Commissioned: June 2026*

---

## 1. Strategic Context

### Who We're Designing For
The primary listener is someone who has always wanted to read certain books but is either time-constrained, has ADHD, dyslexia, or simply finds traditional audiobooks hard to follow. They want the highlights, not the slog — a customized, guided experience somewhere between Cliff's Notes and a podcast. Secondary audience: people who want to produce or share a long-book listening experience (Bible-in-a-year style) with commentary.

**First-impression feeling we're targeting:** Luxury and calm — "This is a premium, quiet experience" — combined with genuine accessibility and warmth: "Finally, someone made this approachable."

### Competitive Gap We Own
Nobody in the audio/book space owns *warm, premium, analog-meets-intelligent*. The space is full of:
- Tech blues (Speechify)
- Amazon orange (Audible)
- Gamified greens (Blinkist)
- Clinical white (LibriVox)

We occupy the **gentlemen's study, modernized** — the feeling of sitting in a well-appointed room with someone smarter than you who is genuinely excited to share what they know.

---

## 2. Brand Direction B — Stratum

### Why This Direction
Direction B keeps the literary soul of the current dark aesthetic but signals ambition. It's the brand that says "we're building the Spotify of serious reading" rather than "we're a beautiful niche product." The DM Serif Display + DM Sans type system is one of the cleanest available and designed to coexist.

The font choice also has a practical benefit: DM Sans has been shown to have better legibility for readers with dyslexia compared to serif body text — this aligns directly with our core audience.

### Design Token Changes

#### Colors
```
OLD                          NEW
#0F0B08 (background)    →   #111010 (obsidian DEFAULT)
#1A1410 (surface)        →   #1C1917 (obsidian.surface)
#0F0B08 (deep bg)        →   #252220 (obsidian.raised)
#2C1810 (border)         →   #2F2B27 (graphite)
#C9A84C (gold accent)    →   #D4933A (amber DEFAULT)
#A88B3A (muted gold)     →   #B87A2A (amber.dim)
#F5F0E8 (text)           →   #EDE8E0 (stone DEFAULT)
#8B7D6B (muted text)     →   #9E968C (stone.mid)
```

Supporting palette additions:
- `#F0B86A` — amber.light (hover states, active elements)
- `#7A9E8A` — sage (progress bars, success states, AI commentary layer)
- `#A8C9B8` — sage.light (secondary progress)

#### Typography
```
OLD                           NEW
Georgia / Cambria (serif)  →  DM Serif Display (headings, brand name, display)
system-ui (sans)           →  DM Sans (all UI text, body copy, labels)
```

Font loading: Google Fonts via CSS `@import` in `globals.css`. Both fonts are variable/optical-size aware.

Base font size: **18px** (up from 16px) — intentional for dyslexic reader accessibility.

#### Spacing & Shape
- Buttons: `rounded-xl` (12px) instead of `rounded` (4px) — softer, more modern
- Cards: `rounded-xl` with `border-[#2F2B27]`
- Border radius globally softened — less "old library frame", more "refined app"

---

## 3. New Copywriting (Hero)

Current: *"The classics, finally made listenable."*
New: **"The classics were written for everyone. Now they listen that way."**

This line speaks directly to the dyslexic and time-constrained listener. It removes the implied criticism of past audiobooks and instead frames Strata as restoration of original intent.

Supporting copy:
- Onboarding: *"Your pace. Your depth. Your Strata."*
- Feature tagline: *"More than an audiobook. A guided experience."*
- CTA: *"Find your first book — free, no card needed"*

---

## 4. File-by-File Change Inventory

### 4.1 Foundation Files

#### `tailwind.config.ts`
- Add full Stratum color system as named tokens: `obsidian`, `amber`, `stone`, `sage`, `graphite`
- Add `fontFamily.serif: ["DM Serif Display"]`, `fontFamily.sans: ["DM Sans"]`
- Keep legacy aliases (`gold`, `ink`, `parchment`) pointing to new values so any missed hardcoded refs still resolve

#### `src/app/globals.css`
- Add Google Fonts `@import` for DM Serif Display + DM Sans
- Update CSS custom properties to Stratum values
- Set base `font-size: 18px` on `html`
- Set `font-family: 'DM Sans'` on `body`
- Set `font-family: 'DM Serif Display'` on all heading elements (`h1`–`h6`)
- Update range input track color to `#2F2B27`, thumb to `#D4933A`
- Soften range thumb: add `box-shadow` glow for active state
- Update global `:focus-visible` ring to amber

#### `src/app/layout.tsx`
- Update `bg-[#0F0B08]` → `bg-[#111010]`
- Update `text-[#F5F0E8]` → `text-[#EDE8E0]`
- Update `themeColor` in viewport → `#111010`
- Update meta description to new copy

---

### 4.2 Navigation — `src/components/app/app-nav.tsx`

**Visual changes:**
- Background: add subtle `bg-obsidian-surface` (was transparent over `#0F0B08`)
- Border: `border-[#2F2B27]` (was `#2C1810`) — slightly cooler
- Logo: `text-amber` `font-serif` — DM Serif Display kicks in automatically
- Logo size: `text-2xl` → `text-xl` with `tracking-tight` — cleaner
- Active links: `text-stone-DEFAULT` (same as before)
- Inactive links: `text-stone-mid` → `text-stone-DEFAULT` on hover
- Admin link: `text-amber` with subtle `bg-amber/5` pill on hover
- Sign out: becomes `text-stone-deep hover:text-stone-mid` — less prominent, appropriate

**Structural changes:**
- Add `backdrop-blur-sm bg-obsidian/80` for a sticky frosted effect on scroll (add `sticky top-0 z-40`)
- Mobile menu: slide-down animation via `transition-all`

---

### 4.3 Landing Page — `src/app/page.tsx`

**Hero section:**
- New headline: *"The classics were written for everyone. Now they listen that way."*
- Headline: `text-5xl md:text-6xl` with `font-serif leading-[1.1]` — tighter, more editorial
- Accent span color: `text-amber`
- Body copy: `text-lg text-stone-mid leading-relaxed max-w-xl` — slightly smaller than `2xl`, more readable
- Primary CTA button: `bg-amber text-obsidian font-semibold px-8 py-4 rounded-xl` — rounded-xl
- Secondary CTA button: `border border-graphite text-stone hover:border-amber/60 rounded-xl`
- "Now featuring" badge: `bg-graphite text-amber` with amber dot — keep, just update colors
- Add subtle horizontal rule or thin amber line above hero — editorial flourish

**Feature Cards (`#features`):**
- Section heading: *"More than an audiobook."* — period gives editorial punch
- Cards: `bg-obsidian-surface border-graphite rounded-xl` hover: `hover:border-amber/30`
- Remove emoji icons — replace with minimal SVG icons (simpler, more premium)
  - Narration → waveform icon
  - Atmospheres → layered circles icon
  - Characters → speech bubble icon
  - Chat → sparkle + message icon
  - Sleep → moon crescent icon
  - Abridgment → sliders icon
- Card description text: `text-stone-mid text-base` (was `text-sm`) — accessibility
- Add ADHD/dyslexia callout card: *"Designed for every kind of reader"* — explicitly invite the audience

**Book Spotlight (`#books`):**
- Section bg: `bg-obsidian-surface` (was `#1A1410`)
- Book cover placeholder: replace static block with a styled card that looks like an actual book spine — dark spine with amber title lettering, thin amber border
- Tags: `bg-obsidian-raised text-stone-mid rounded-full` — subtler
- CTA: amber button, rounded-xl

**Pricing (`#pricing`):**
- Featured card (Pro): `bg-amber text-obsidian` — keep inverted, update to amber
- Non-featured cards: `bg-obsidian-surface border-graphite`
- Checkmarks: `text-sage` on dark cards (friendlier than gold), `text-obsidian/60` on amber card
- Annual plan: add "Most Value" badge instead of just the save % — psychological framing
- CTA on featured card: `bg-obsidian-raised text-amber font-semibold`
- Price numbers: `font-serif` for visual hierarchy

**Footer:**
- Logo: `font-serif text-amber`
- Links: add "Privacy" and "Terms" text links
- Tagline: *"Bringing great books to every kind of reader."*

---

### 4.4 Auth Pages

#### `src/app/app/signin/page.tsx` & `src/app/app/signup/page.tsx`
- Background: `bg-[#111010]`
- Card: `bg-obsidian-surface border-graphite rounded-2xl p-8`
- Logo link: `font-serif text-2xl text-amber`
- Subtitle: `text-stone-mid`

#### `src/components/ui/auth-form.tsx`
- Inputs: `bg-obsidian-raised border-graphite rounded-xl px-4 py-3 text-stone`
- Input focus: `focus:border-amber focus-visible:ring-amber`
- Labels: `text-stone-mid text-sm`
- Submit button: `bg-amber text-obsidian font-semibold py-3 rounded-xl hover:bg-amber-light`
- Error state: `bg-red-900/20 border-red-400/20 text-red-300 rounded-lg`
- Min touch target on button: `min-h-[48px]` — accessibility

---

### 4.5 Library — `src/app/app/library/page.tsx`

- Page bg: `bg-[#111010]`
- Page heading: `font-serif text-3xl text-stone`
- Subtitle: `text-stone-mid`

**Upgrade banner:**
- `bg-amber/10 border-amber/25 rounded-xl`
- Title: `text-amber font-semibold`
- Button: `bg-amber text-obsidian rounded-xl`

**Book cards:**
- `bg-obsidian-surface border-graphite rounded-xl p-6`
- Hover: `hover:border-amber/25 transition-colors`
- Book title: `font-serif text-2xl text-stone`
- Author: `text-stone-mid`
- Status badge: `rounded-full` — keep semantic colors (green/blue/gray) but soften opacity
- Tags: `bg-obsidian-raised text-stone-mid rounded-full text-xs px-3 py-1`
- Sleep-rated tag: `bg-amber/10 text-amber border border-amber/20 rounded-full`
- Progress bar track: `bg-graphite h-1 rounded-full`
- Progress fill: `bg-sage` (not amber — sage for progress is more readable for colorblind users)
- "Open book" button: `bg-amber text-obsidian rounded-xl font-medium`

**Skeleton loading:**
- Skeleton bg: `bg-obsidian-raised animate-pulse` (same)
- Skeleton fill: `bg-graphite`

---

### 4.6 Book Detail — `src/app/app/books/[slug]/page.tsx`

**Book header:**
- Bg: `bg-obsidian-surface border-b border-graphite`
- Cover placeholder: styled book spine — `bg-obsidian-raised border border-amber/15 rounded`
- Title: `font-serif text-3xl text-stone`
- Author: `text-stone-mid`
- Tags: `bg-obsidian-raised text-stone-mid rounded-full`
- Pro/free badge: `bg-amber/10 text-amber border border-amber/20 rounded-full`

**Episode list:**
- Section label: `text-stone-deep text-xs uppercase tracking-widest`
- Episode rows: `bg-obsidian-surface border-graphite rounded-xl p-4 hover:border-amber/25`
- Episode number bubble: `bg-obsidian-raised text-stone-mid rounded-full w-8 h-8` — min touch 44px via padding
- Episode title: `text-stone font-medium text-base`
- Must Read badge: `bg-amber/15 text-amber rounded-full text-xs`
- Duration: `text-stone-deep text-xs`
- Play indicator: replace `▶ Play` text with a small SVG play icon in amber
- Locked episodes: `opacity-50 cursor-not-allowed`

**Paywall card:**
- `bg-obsidian-surface border border-amber/20 rounded-xl p-6`
- Upgrade button: `bg-amber text-obsidian rounded-xl font-semibold`

---

### 4.7 Episode Player — `src/app/app/listen/[bookSlug]/[episodeSlug]/page.tsx`

The player is the most important screen. It needs the most care.

**General:**
- Background: `bg-[#111010]` with a very subtle radial gradient — `radial-gradient(ellipse at 50% 0%, #1C1917 0%, #111010 70%)` — gives depth without drama
- All text: DM Sans via globals — no changes needed on font family

**Player card / main area:**
- `bg-obsidian-surface border-graphite rounded-2xl` with `shadow-2xl shadow-black/50`
- Book title: `font-serif text-xl text-stone`
- Episode title: `text-stone-mid text-sm`

**Progress bar:**
- Track: `bg-graphite` — thinner, 4px
- Fill: `bg-amber` — using `linear-gradient(to right, #D4933A, #F0B86A)` for visual depth
- Thumb: `bg-amber` with amber glow (already in globals)

**Playback controls:**
- Play/pause button: `bg-amber text-obsidian rounded-full w-16 h-16` — large, touch-friendly
- Skip buttons: `text-stone-mid hover:text-stone` with hover bg `bg-obsidian-raised rounded-full p-2`
- Speed button: `bg-obsidian-raised text-stone-mid rounded-lg px-3 py-1.5 text-sm`

**Volume / atmosphere sliders:**
- Labels: `text-stone-mid text-xs uppercase tracking-wide`
- Track: `bg-graphite` (4px)
- Thumb: amber

**Mode controls (Commentary, Focus, Sleep):**
- Active mode: `bg-amber/15 text-amber border border-amber/25 rounded-xl`
- Inactive mode: `bg-obsidian-raised text-stone-mid border-transparent rounded-xl hover:border-graphite`

**Commentary panel:**
- `bg-obsidian-raised border-l-2 border-amber/40 rounded-r-xl`
- Commentary text: `text-stone text-base leading-relaxed` — 18px base, readable

**Sleep overlay:**
- `bg-black/95` backdrop
- Resume button: `bg-amber text-obsidian rounded-xl`

**Navigation (prev/next):**
- `text-stone-mid hover:text-amber transition-colors`

---

### 4.8 Account — `src/app/app/account/page.tsx`

- Page bg: `bg-[#111010]`
- All cards: `bg-obsidian-surface border-graphite rounded-xl p-6`
- Section labels (`Profile`, `Subscription`, etc.): `text-stone-deep text-xs uppercase tracking-widest`
- Data values: `text-stone text-sm`
- Label keys: `text-stone-mid text-sm`

**Subscription card:**
- Pro badge: `bg-amber/15 text-amber rounded-full`
- Upgrade button: `bg-amber text-obsidian rounded-xl font-semibold`

**Voice selector:**
- Active voice: `border-amber bg-amber/10`
- Inactive voice: `border-graphite hover:border-stone-mid`
- "Selected" tag: `text-amber text-xs uppercase tracking-widest`

**Stat cards:**
- `bg-obsidian-surface border-graphite rounded-xl p-5`
- Value: `font-serif text-2xl text-stone`
- Label: `text-stone-mid text-xs uppercase tracking-widest`

**Activity / streak:**
- Streak ring: `bg-amber/10 border border-amber/20 rounded-full w-14 h-14`
- Streak count: `font-serif text-2xl text-stone`

**Badges:**
- Earned: `bg-amber/10 border border-amber/20 text-amber rounded-full`
- Unearned: `border-graphite text-stone-deep opacity-50 rounded-full`

**Admin card:**
- `border-amber/25` border, `text-amber` heading
- Link: `text-amber hover:underline`

**Dev controls:**
- `border-sage/25` border, `text-sage` heading

**Sign out:**
- `text-red-400/80 hover:text-red-300` — less alarming than full red

---

### 4.9 Pages Not Yet Built (Future Pass)
These pages exist in the repo but haven't been audited for the new design system. Apply the Stratum token replacement in a follow-up task:

- `src/app/app/chat/page.tsx` — AI Book Chat
- `src/app/app/notes/page.tsx` — Notes
- `src/app/app/highlights/page.tsx` — Highlights
- `src/app/admin/` — Admin portal (intentionally different feel — keep dark but use blue instead of amber)

---

## 5. Accessibility Commitments

These are non-negotiable, built into the design:

| Standard | Requirement | How We Meet It |
|---|---|---|
| WCAG AA contrast | 4.5:1 text/bg | `#EDE8E0` on `#111010` = 14.8:1 ✅ |
| Large text contrast | 3:1 | `#D4933A` on `#111010` = 5.9:1 ✅ |
| Minimum body size | 16px | Set to 18px ✅ |
| Touch targets | 44×44px min | All buttons `min-h-[48px]` or `w-14 h-14` ✅ |
| Focus visibility | 2px outline | `focus-visible` ring in amber ✅ |
| Dyslexia-friendly font | Rounded sans for body | DM Sans (rounded terminals) ✅ |
| Reduced motion | No auto-play animations | All transitions are `transition-colors` only ✅ |

---

## 6. Implementation Order

### Phase 1 — Foundation (do first, unblocks everything)
1. `tailwind.config.ts` — new token system
2. `src/app/globals.css` — Google Fonts + CSS vars + base type
3. `src/app/layout.tsx` — update bg/text classes + meta

### Phase 2 — Shell (visible on every page)
4. `src/components/app/app-nav.tsx` — sticky nav, new tokens, backdrop blur
5. `src/components/ui/auth-form.tsx` — inputs, button, error state

### Phase 3 — Pages (can be done in parallel after Phase 1+2)
6. `src/app/page.tsx` — landing page, new copy + all design tokens
7. `src/app/app/signin/page.tsx` + `src/app/app/signup/page.tsx`
8. `src/app/app/library/page.tsx`
9. `src/app/app/books/[slug]/page.tsx`
10. `src/app/app/listen/[bookSlug]/[episodeSlug]/page.tsx`
11. `src/app/app/account/page.tsx`

### Phase 4 — Future pass
12. Chat, Notes, Highlights pages
13. Admin portal (separate design language — blue accent, not amber)

---

## 7. What We're Not Changing

- **All functionality** — zero behavior changes, pure visual overhaul
- **Auth routes** — custom JWT flow stays
- **API routes** — untouched
- **Admin portal** — intentionally separate from consumer-facing design
- **Database schema** — untouched
- **Component structure** — same component tree, new class names

---

## 8. Definition of Done

- [ ] App compiles with zero TypeScript errors
- [ ] Landing page renders with new copy + Stratum tokens
- [ ] Auth pages render with DM Sans, rounded inputs, amber CTA
- [ ] Library page renders with new card system
- [ ] Book detail renders with new episode rows
- [ ] Player renders with new progress bar + control styles
- [ ] Account page renders with new card + stat system
- [ ] AppNav renders sticky with backdrop blur
- [ ] All primary text passes WCAG AA contrast check
- [ ] No hardcoded old color values (`#0F0B08`, `#1A1410`, `#2C1810`, `#C9A84C`, `#F5F0E8`, `#8B7D6B`) remain in consumer-facing pages
