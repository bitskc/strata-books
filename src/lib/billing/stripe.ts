import Stripe from "stripe";
import { getBillingStripeEnv } from "@/lib/billing/config";

export function createStripeClient(): Stripe {
  const env = getBillingStripeEnv();
  if (!env) {
    throw new Error(
      "Stripe API mode is not configured. Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, and STRIPE_PRO_PRICE_ID."
    );
  }

  return new Stripe(env.secretKey, {
    // Use SDK default API version for compatibility with current Stripe types.
  });
}
