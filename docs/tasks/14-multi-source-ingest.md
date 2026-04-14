# Task 14 — Multi-Source Book Ingest & File Upload

**Status:** ⏳ Pending
**Depends on:** Task #11 (Staged Pipeline Architecture)

## What & Why
The pipeline currently only works with Project Gutenberg URLs. This opens content ingestion to Standard Ebooks, Public Domain Library, and direct file uploads (EPUB, PDF, plain text) using a source adapter pattern — each source produces the same normalized intermediate format.

## Done looks like
- "Add New Book" form accepts either a URL from any supported source OR a file upload (EPUB, PDF, .txt)
- Project Gutenberg URLs continue to work exactly as before
- Standard Ebooks URLs (`standardebooks.org/ebooks/...`) — fetch text, extract clean prose, pull cover image, pre-fill title and author
- Public Domain Library URLs (`publicdomainlibrary.org/...`) — fetch page, find EPUB download link, download and parse EPUB
- EPUB file upload — parse chapters in order, strip HTML, extract title/author from metadata
- PDF file upload — extract text layer; title and author left blank for manual entry (PDF metadata unreliable)
- Plain text (.txt) upload — use text directly; title and author entered manually
- Pre-flight confirmation panel after source resolution: editable title, author, cover image URL, character count, preview of first 500–1000 chars — admin must confirm before pipeline starts
- Unsupported URLs show a clear error explaining which sources are supported

## Out of scope
- Scraping arbitrary public domain websites
- OCR from image-based PDFs (text-layer only)
- DRM-protected or copyright-restricted files
- Bulk import of multiple books

## Tasks
1. **Source adapter interface** — TypeScript interface: `{ title, author, cleanText, coverImageUrl?, sourceUrl, sourceType }`. Refactor `gutenberg.ts` as the first adapter
2. **Standard Ebooks adapter** — Detect `standardebooks.org` URLs. Fetch single-page text reader, strip boilerplate, extract clean prose and cover image from CDN, parse title/author from metadata tags
3. **Public Domain Library adapter** — Detect `publicdomainlibrary.org` URLs. Fetch page, find EPUB download link, download EPUB, pass to EPUB parser
4. **EPUB file parser** — Install `epub2` or `epub-parser`. Extract chapters in reading order, strip HTML, concatenate text. Extract title and author from EPUB metadata. Used by both EPUB upload and Public Domain Library adapter
5. **PDF text extraction** — Install `pdf-parse`. Extract text layer. Leave title/author blank. Warn if extracted text appears very short
6. **Source detection and routing** — Update trigger endpoint to accept either `sourceUrl` or file upload (multipart). Auto-detect source from URL domain. Configure Next.js body size limit ≥ 20MB for EPUB/PDF uploads
7. **Admin UI: expanded Add New Book form** — "From URL" tab (any source, auto-detected with badge) and "Upload File" tab (drag-and-drop/file picker accepting .epub, .pdf, .txt). Pre-flight confirmation panel with editable metadata, character count, scrollable text preview before starting pipeline

## Relevant files
- `src/lib/pipeline/gutenberg.ts`
- `src/lib/pipeline/sources/` (to be created — adapters directory)
- `src/lib/pipeline/runner.ts`
- `src/app/api/pipeline/trigger/route.ts`
- `src/app/admin/pipeline/page.tsx`
- `shared/schema.ts`
