# Strata

An AI-guided audiobook platform that transforms public domain classics into immersive, narrated experiences.

## Overview

Strata turns the world's greatest public domain books into guided, immersive audio experiences with AI-powered commentary, ambient atmospheres, and interactive Q&A. The MVP flagship title is *The Brothers Karamazov* by Fyodor Dostoevsky.

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Styling**: Tailwind CSS
- **Language**: TypeScript
- **Runtime**: Node.js 20
- **Package Manager**: npm

## Planned Integrations (per PRD)

- **Claude API (Anthropic)**: Text segmentation, tagging, commentary generation
- **ElevenLabs API**: Narration, multi-voice character generation, sound effects
- **Supabase**: Database (PostgreSQL) and Storage
- **Stripe**: Payments and subscriptions
- **n8n**: Pipeline orchestration automation

## Project Structure

```
src/
  app/
    layout.tsx      - Root layout with metadata
    page.tsx        - Landing page
    globals.css     - Global styles with Tailwind
  components/       - Reusable React components
  lib/              - Utility functions and helpers
```

## Running Locally

```bash
npm run dev   # Starts on port 5000
```

## Key Features (MVP)

1. Guided narration with embedded AI commentary
2. Ambient soundscapes per scene
3. Multi-voice character narration
4. AI Book Chat (RAG-based Q&A)
5. Sleep Mode and Focus Mode
6. Dynamic abridgment levels (Full / Standard / Essentials / Highlights)
7. Notes & highlights synced to audio positions
8. Subscription tiers: Free / Pro ($9/mo) / Annual ($79/yr)

## Design Language

- Dark, rich aesthetic: near-black background (`#0F0B08`), parchment text (`#F5F0E8`), gold accents (`#C9A84C`)
- Serif typography (Georgia) for headings and brand
- Warm browns and muted golds for UI depth
