# Task 15 — Routing, Navigation & Domain Fixes

**Status:** ⏳ Pending
**Depends on:** None (independent)
**Domain:** `stratabooks.app` / `app.stratabooks.app`

## What & Why
Several routing issues cause broken navigation in production and expose a security gap on the admin route. All issues stem from the middleware and internal navigation links not being consistent with the subdomain architecture.

## Done looks like
- `app.stratabooks.app/admin` and all sub-paths are fully protected — any user without admin status is redirected server-side before any page renders (no client-side-only check)
- An unauthenticated visitor hitting any admin URL is redirected to sign-in
- Admin pages resolve and render correctly in production (no 404)
- All marketing site links (`stratabooks.app`) pointing into the app use absolute URLs (`https://app.stratabooks.app/library`, etc.); in development fall back to `/app/library`, `/app/signin`, `/app/signup`
- Inside the app, browser URLs are clean: `app.stratabooks.app/library`, `app.stratabooks.app/account`, `app.stratabooks.app/signin` (no `/app/` in URL bar)
- Auth failure redirects route to `/signin` with a clean URL
- `NEXT_PUBLIC_ROOT_DOMAIN=stratabooks.app` is set

## Out of scope
- Moving admin to a separate subdomain
- Any visual or content changes to navigation components
- API route protection (already handled per-route)

## Tasks
1. **Middleware: admin path protection and rewrite fix** — In production `app-subdomain` branch of `src/middleware.ts`, add explicit check: if `pathname.startsWith('/admin')`, verify `session?.isAdmin` and redirect to `/signin` if not. Exclude `/admin` paths from the `/app/*` generic rewrite
2. **Middleware: clean up redirect targets** — Change all redirect targets from `/app/signin` to `/signin` and `/app/library?upgrade=1` to `/library?upgrade=1`. Public path check for production branch must cover clean paths (`/signin`, `/signup`) to avoid redirect loops
3. **Marketing site: fix cross-domain links** — In `src/app/page.tsx`, replace all relative `/app/*` hrefs with environment-aware absolute URLs. In production (when `NEXT_PUBLIC_ROOT_DOMAIN` is set), use `https://app.${NEXT_PUBLIC_ROOT_DOMAIN}/library` etc. In development, fall back to `/app/*` prefixed paths
4. **In-app navigation: strip `/app/` prefix** — Inside all app pages and shared components, change all `href="/app/*"` and `router.push("/app/*")` to use clean paths without `/app/` prefix (`/library`, `/account`, `/signin`, `/signup`)
5. **Verify admin link** — `href="/admin"` in account page is correct once middleware fix (task 1) is applied; verify resolves correctly
6. **Domain environment variable** — Set `NEXT_PUBLIC_ROOT_DOMAIN=stratabooks.app` as environment variable

## Relevant files
- `src/middleware.ts`
- `src/app/admin/layout.tsx`
- `src/app/page.tsx`
- `src/app/app/account/page.tsx`
- `src/app/app/library/page.tsx`
- `src/app/app/signin/page.tsx`
- `src/app/app/signup/page.tsx`
- `src/components/ui/auth-form.tsx`
- `src/lib/auth.ts`
