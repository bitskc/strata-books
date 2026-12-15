import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service — Strata",
  description: "The terms that govern your use of Strata.",
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 2026">
      <p className="mt-8 text-stone-mid leading-relaxed">
        By creating an account or using Strata you agree to these terms. If you do not agree, do
        not use the service.
      </p>

      <LegalSection title="The service">
        <p>
          Strata provides guided audio editions of public-domain books: narration, ambient
          atmosphere, and commentary. Some content is free; Pro unlocks the rest and additional
          features. We may change, add, or remove features and content.
        </p>
      </LegalSection>

      <LegalSection title="Your account">
        <p>
          You must provide accurate information, be at least 13, and keep your password secure.
          You are responsible for activity under your account. Do not share access or attempt to
          bypass the paywall, rate limits, or security measures.
        </p>
      </LegalSection>

      <LegalSection title="Subscriptions and billing">
        <p>
          Pro is a paid subscription billed through Stripe, monthly or annually at the price shown
          at checkout. Subscriptions renew automatically until cancelled; cancelling stops future
          renewals and you keep access until the end of the paid period. Except where the law
          requires otherwise, fees already paid are non-refundable. We may change prices with
          advance notice before your next renewal.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>
          Do not scrape, bulk-download, redistribute, or resell our audio, generated commentary, or
          artwork; do not use the service for anything unlawful; and do not interfere with its
          operation. We may suspend or terminate accounts that violate these terms.
        </p>
      </LegalSection>

      <LegalSection title="Content and AI-generated material">
        <p>
          The underlying books are in the public domain. Our narration, commentary, artwork, and
          software are protected and licensed to you for personal, non-commercial listening.
          Commentary is generated with AI, checked against the source text, and may contain
          errors or reflect interpretation; it is educational, not authoritative, and is labeled
          as such in the app. You keep ownership of the notes, highlights, and chat messages you
          create and grant us the right to store and process them to provide the service.
        </p>
      </LegalSection>

      <LegalSection title="Disclaimers and liability">
        <p>
          The service is provided “as is” and “as available” without warranties of any kind. To
          the maximum extent permitted by law, Strata is not liable for indirect, incidental, or
          consequential damages, and our total liability for any claim is limited to the amount
          you paid us in the 12 months before the claim.
        </p>
      </LegalSection>

      <LegalSection title="Termination">
        <p>
          You may stop using Strata and delete your account at any time. We may suspend or end the
          service or your access for violations or operational reasons.
        </p>
      </LegalSection>

      <LegalSection title="Changes and contact">
        <p>
          We may update these terms; continued use after a change means you accept it. See also our{" "}
          <Link href="/privacy" className="text-amber hover:underline">Privacy Policy</Link>.
          Questions: <ContactLine />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
