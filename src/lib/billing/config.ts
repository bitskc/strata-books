export interface BillingEnv {
  checkoutUrl: string;
}

export function getBillingEnv(): BillingEnv | null {
  const checkoutUrl = process.env.STRIPE_CHECKOUT_URL;
  if (!checkoutUrl) {
    return null;
  }
  return { checkoutUrl };
}

export function isBillingConfigured(): boolean {
  return getBillingEnv() !== null;
}
