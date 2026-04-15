export interface BillingHostedEnv {
  checkoutUrl: string;
}

export interface BillingStripeEnv {
  secretKey: string;
  webhookSecret: string;
  proPriceId: string;
}

export function getBillingHostedEnv(): BillingHostedEnv | null {
  const checkoutUrl = process.env.STRIPE_CHECKOUT_URL;
  if (!checkoutUrl) {
    return null;
  }
  return { checkoutUrl };
}

export function getBillingStripeEnv(): BillingStripeEnv | null {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const proPriceId = process.env.STRIPE_PRO_PRICE_ID;

  if (!secretKey || !webhookSecret || !proPriceId) {
    return null;
  }

  return {
    secretKey,
    webhookSecret,
    proPriceId,
  };
}

export function isBillingConfigured(): boolean {
  return getBillingStripeEnv() !== null || getBillingHostedEnv() !== null;
}
