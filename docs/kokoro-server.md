# Kokoro TTS server (free, unlimited narration)

Strata can render narration on a self-hosted [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI)
server: no per-character fee and no request quota. Use it as the primary
provider (`TTS_PROVIDER=kokoro`) or as the overflow lane behind Gemini
(default chain when `KOKORO_BASE_URL` is set: gemini → kokoro → edge).

It **cannot run on Vercel**. Run it on a home server or Mac and reach it over a
tunnel.

## Run it

Pin a release tag, not `:latest` (see the project's releases page).

```sh
# CPU
docker run -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-cpu:<tag>
# NVIDIA GPU
docker run --gpus all -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-gpu:<tag>
```

Apple Silicon: run the project natively (see its README) or use the CPU image.
Published figures: a GPU renders ~35-100x realtime (a novel in minutes); a
many-core CPU ~5x (hours). Verify on your hardware.

## Expose it safely

The server has no authentication of its own. Never publish it directly.
Put a tunnel (Cloudflare Tunnel / Tailscale Funnel) in front that requires a
shared secret and forwards `Authorization: Bearer <secret>` checks, then set:

| Setting | Value |
|---|---|
| `KOKORO_BASE_URL` | the tunnel URL, e.g. `https://kokoro.example.com` |
| `KOKORO_API_KEY` | the shared secret (sent as a Bearer token) |
| `KOKORO_MODEL` | optional, default `kokoro` |

## Behaviour

- Before each batch Strata calls `GET /v1/audio/voices`; if the server is
  unreachable or unhealthy the provider fails fast (cached 30 s) and the
  fallback chain takes over. A render never hangs on an offline box.
- Text is sent in ~3 000-character chunks, sequentially, to `POST /v1/audio/speech`
  (`response_format: mp3`); `pace: sleep` uses speed 0.85.
- Voices: `adam`→`am_michael`, `rachel`→`af_heart`, `bella`→`af_nicole`; any
  Kokoro voice id (`bf_emma`) or weighted blend (`af_heart(0.6)+af_bella(0.4)`)
  passes through.
- Audio is re-encoded to 128 kbps mono MP3 so durations and transcript cues
  are measured exactly.

Not verified against a live server in this repo's CI.
