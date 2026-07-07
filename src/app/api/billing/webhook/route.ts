import { NextResponse } from "next/server";
import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, stripeWebhookEvents } from "../../../../../shared/schema";
import { createStripeClient } from "@/lib/billing/stripe";
import { getBillingStripeEnv } from "@/lib/billing/config";

function isProStatus(status: string): boolean {
  return status === "trialing" || status === "active";
}

async function updateUserFromSubscription(subscription: Stripe.Subscription) {
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer?.id;

  if (!customerId) return;

  const status = subscription.status;
  const nextTier: "free" | "pro" = isProStatus(status) ? "pro" : "free";

  await db
    .update(users)
    .set({
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscription.id,
      stripeSubscriptionStatus: status,
      tier: nextTier,
      updatedAt: new Date(),
    })
    .where(eq(users.stripeCustomerId, customerId));

}

export async function POST(req: Request) {
  const env = getBillingStripeEnv();
  if (!env) {
    return NextResponse.json(
      { error: "Stripe webhook is not configured" },
      { status: 503 }
    );
  }

  const stripe = createStripeClient();
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, env.webhookSecret);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Invalid webhook signature",
      },
      { status: 400 }
    );
  }

  switch (event.type) {
    case "checkout.session.completed":
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      break;
    default:
      // Ignore unsupported event types early — no idempotency write needed
      return NextResponse.json({ received: true });
  }

  // Idempotency (cheap pre-check): skip events we have already fully processed.
  const [alreadyProcessed] = await db
    .select({ eventId: stripeWebhookEvents.eventId })
    .from(stripeWebhookEvents)
    .where(eq(stripeWebhookEvents.eventId, event.id))
    .limit(1);
  if (alreadyProcessed) {
    return NextResponse.json({ received: true });
  }

  // Apply side effects BEFORE marking the event processed. If the user update
  // throws, we never write the idempotency marker, so the error propagates
  // (5xx) and Stripe retries — on retry, updateUserFromSubscription runs again
  // (it sets absolute tier state, so re-running is safe). This prevents the
  // tier-desync where an event is marked done but the user was never updated.
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode === "subscription" && session.subscription) {
        const subId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription.id;
        const subscription = await stripe.subscriptions.retrieve(subId);
        await updateUserFromSubscription(subscription);
      }
      break;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      await updateUserFromSubscription(subscription);
      break;
    }

    default:
      break;
  }

  // Side effects succeeded → record the event so retries/duplicates are skipped.
  // A concurrent duplicate delivery may race past the pre-check above; the
  // primary-key conflict is absorbed by onConflictDoNothing. Any OTHER DB error
  // surfaces (→ 5xx) so Stripe retries and the marker isn't silently lost —
  // rather than a bare catch that would mask a real persistence failure.
  await db
    .insert(stripeWebhookEvents)
    .values({ eventId: event.id, eventType: event.type })
    .onConflictDoNothing();

  return NextResponse.json({ received: true });
}
