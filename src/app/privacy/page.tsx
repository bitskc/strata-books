import type { Metadata } from "next";
import { ContactLine, LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy — Strata",
  description: "What Strata collects, why, who processes it, and your choices.",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 2026">
      <p className="mt-8 text-stone-mid leading-relaxed">
        Strata turns public-domain books into guided audio experiences. This page explains what
        we collect when you use it, why, and what you can ask us to do with it.
      </p>

      <LegalSection title="What we collect">
        <ul className="list-disc space-y-2 pl-5">
          <li><strong className="text-stone">Account:</strong> email address, optional name, and a salted hash of your password (never the password itself).</li>
          <li><strong className="text-stone">Subscription:</strong> your plan (free or Pro) and your Stripe customer and subscription identifiers. Card details go directly to Stripe; we never see or store them.</li>
          <li><strong className="text-stone">Your activity:</strong> listening progress, bookmarks, streak, notes, highlights, and the questions and replies in book chat.</li>
          <li><strong className="text-stone">Waitlist:</strong> the email address you submit.</li>
          <li><strong className="text-stone">Technical:</strong> IP address and request metadata, used for rate limiting, abuse prevention, and server logs.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Cookies and local storage">
        <p>
          We set one essential cookie, <code>strata_session</code>, to keep you signed in. We also
          store a few playback preferences (such as narration voice per book) in your browser’s
          local storage, and the app may cache audio and pages in a service worker for speed. We
          do not use advertising or third-party analytics cookies.
        </p>
      </LegalSection>

      <LegalSection title="How we use it">
        <p>
          To run your account, deliver and resume audio, sync your progress and notes, process
          payments, answer your chat questions, secure the service, and respond to you. We do not
          sell your personal information and do not use it for advertising.
        </p>
      </LegalSection>

      <LegalSection title="Who processes it">
        <ul className="list-disc space-y-2 pl-5">
          <li><strong className="text-stone">Hosting and database:</strong> our hosting platform and Postgres provider, plus object storage for audio and images.</li>
          <li><strong className="text-stone">Stripe:</strong> payments and subscription billing.</li>
          <li><strong className="text-stone">AI providers:</strong> when you use book chat, your message and relevant book text are sent to a large-language-model provider (currently Anthropic or Google Gemini) to generate a reply. Do not put sensitive personal information in chat.</li>
        </ul>
        <p>
          Book text, narration, and commentary generation use public-domain works and do not
          involve your personal data.
        </p>
      </LegalSection>

      <LegalSection title="Retention">
        <p>
          We keep account data while your account is active. Delete your account by contacting us
          and we will remove your personal data, except records we must keep for tax, fraud
          prevention, or legal reasons (for example Stripe payment records).
        </p>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          You can ask us to access, correct, export, or delete your data, or to remove you from
          the waitlist, at any time. Notes and highlights can be exported from within the app.
          Depending on where you live, you may have additional rights under laws such as the GDPR
          or CCPA; we will honor them on request.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>Strata is not directed to children under 13 and we do not knowingly collect their data.</p>
      </LegalSection>

      <LegalSection title="Security">
        <p>
          Passwords are hashed, sessions are signed, audio is served only through authenticated
          endpoints, and traffic is encrypted in transit. No system is perfectly secure; if a
          breach affects you we will notify you as the law requires.
        </p>
      </LegalSection>

      <LegalSection title="Changes and contact">
        <p>
          We will update the date above when this policy changes and tell you about material
          changes. Questions or requests: <ContactLine />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
