# Task 04 — Stripe Subscriptions

**Status:** ⏳ Pending

## What & Why
Add the Free/Pro paywall so Strata can generate revenue. Pro unlocks the full library, dual-track atmospheres, AI Chat, notes/highlights, and voice selection.

## Done looks like
- Free users can access 3 episodes per book before hitting an upgrade prompt
- The upgrade flow takes users to a Stripe Checkout session
- Successful payment upgrades the user's `tier` field to `pro` immediately via webhook
- Pro users see no paywall and have access to all Pro features
- A `/account` page shows current plan, next billing date, and a "Manage Subscription" link to the Stripe billing portal
- Cancellation and failed payments handled gracefully (tier reverts to Free on cancellation)

## Out of scope
- Annual vs monthly pricing toggle on landing (show both prices, single checkout flow)
- Book request paid add-on
- Invoice/receipt emails (Stripe sends these automatically)

## Tasks
1. **Stripe backend setup** — Install Stripe SDK, API keys as environment secrets, `/api/stripe/checkout` endpoint
2. **Webhook handler** — `/api/stripe/webhook` for `checkout.session.completed`, `customer.subscription.deleted`, `invoice.payment_failed`
3. **Paywall enforcement** — Middleware/server checks user tier before serving Pro content
4. **Upgrade UI** — Upgrade prompts at episode paywall and pricing/account pages
5. **Billing portal** — "Manage Subscription" link to Stripe Customer Portal

## Relevant files
- `src/app/api/stripe/checkout/route.ts` (to be created)
- `src/app/api/stripe/webhook/route.ts` (to be created)
- `src/middleware.ts`
- `shared/schema.ts`
- `src/app/app/account/page.tsx`
