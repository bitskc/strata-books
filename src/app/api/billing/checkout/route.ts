import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  getBillingHostedEnv,
  getBillingStripeEnv,
} from "@/lib/billing/config";
import { createStripeClient } from "@/lib/billing/stripe";
import { users } from "../../../../../shared/schema";
import { eq } from "drizzle-orm";
import { getProfileFromSession } from "@/lib/user-profile";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await getProfileFromSession(session);
  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  // Read entitlement from the DB, not the (30-day) JWT, so upgrades take
  // effect immediately.
  if (profile.tier === "pro") {
    return NextResponse.json(
      { error: "You already have Pro access" },
      { status: 409 }
    );
  }

  const stripeEnv = getBillingStripeEnv();
  if (stripeEnv) {
    const stripe = createStripeClient();
    const origin = new URL(req.url).origin;

    let stripeCustomerId = profile.stripeCustomerId;
    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: profile.email,
        metadata: {
          appUserId: String(profile.id),
        },
      });
      stripeCustomerId = customer.id;

      await db
        .update(users)
        .set({
          stripeCustomerId,
          updatedAt: new Date(),
        })
        .where(eq(users.id, profile.id));
    }

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: stripeCustomerId,
      success_url: `${origin}/app/account?checkout=success`,
      cancel_url: `${origin}/app/account?checkout=cancelled`,
      line_items: [
        {
          price: stripeEnv.proPriceId,
          quantity: 1,
        },
      ],
      metadata: {
        appUserId: String(profile.id),
      },
    });

    if (!checkoutSession.url) {
      return NextResponse.json(
        { error: "Failed to create checkout URL" },
        { status: 502 }
      );
    }

    return NextResponse.json({ checkoutUrl: checkoutSession.url });
  }

  const hostedEnv = getBillingHostedEnv();
  if (!hostedEnv) {
    return NextResponse.json(
      {
        error:
          "Billing is not configured yet. Set Stripe env vars to enable upgrades.",
      },
      { status: 503 }
    );
  }

  return NextResponse.json({ checkoutUrl: hostedEnv.checkoutUrl });
}
