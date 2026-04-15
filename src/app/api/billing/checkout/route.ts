import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getBillingEnv } from "@/lib/billing/config";

export async function POST() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.tier === "pro") {
    return NextResponse.json(
      { error: "You already have Pro access" },
      { status: 409 }
    );
  }

  const billingEnv = getBillingEnv();
  if (!billingEnv) {
    return NextResponse.json(
      {
        error:
          "Billing is not configured yet. Set STRIPE_CHECKOUT_URL to enable upgrades.",
      },
      { status: 503 }
    );
  }

  return NextResponse.json({ checkoutUrl: billingEnv.checkoutUrl });
}
