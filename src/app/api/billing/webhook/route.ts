import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, stripeWebhookEvents } from "../../../../../shared/schema";
import { createStripeClient } from "@/lib/billing/stripe";
import { getBillingStripeEnv } from "@/lib/billing/config";
import { getSupabaseAdminEnv } from "@/lib/supabase/config";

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

  // Sync tier to Supabase app_metadata so middleware JWT check stays accurate
  const adminEnv = getSupabaseAdminEnv();
  if (adminEnv) {
    const [updated] = await db
      .select({ authId: users.authId })
      .from(users)
      .where(eq(users.stripeCustomerId, customerId))
      .limit(1);

    if (updated?.authId) {
      const supabaseAdmin = createSupabaseAdmin(adminEnv.url, adminEnv.serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await supabaseAdmin.auth.admin.updateUserById(updated.authId, {
        app_metadata: { tier: nextTier },
      });
    }
  }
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

  // Idempotency: skip events we have already processed
  try {
    await db.insert(stripeWebhookEvents).values({
      eventId: event.id,
      eventType: event.type,
    });
  } catch {
    // Primary key conflict → already processed
    return NextResponse.json({ received: true });
  }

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

  return NextResponse.json({ received: true });
}
