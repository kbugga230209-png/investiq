import type { Metadata } from "next";
import {
  PublicPage,
  LegalContent,
  Placeholder,
} from "@/components/layout/page-hero";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How InvestIQ collects, uses, stores and protects your personal information — including demo-mode data handling.",
};

export default function PrivacyPage() {
  return (
    <PublicPage
      eyebrow="Legal"
      title="Privacy Policy"
      description="Your data should be as safe as your money on this platform — which is to say, we take both seriously."
    >
      <LegalContent
        updated="4 December 2026 (draft)"
        sections={[
          {
            heading: "Who we are",
            body: (
              <>
                <p>
                  InvestIQ is a financial education and virtual stock market
                  platform operated by{" "}
                  <Placeholder>[legal entity — to be confirmed]</Placeholder>{" "}
                  (&ldquo;InvestIQ&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;).
                  This policy explains what we do with personal information
                  when you use investiq.in (the &ldquo;Service&rdquo;).
                </p>
                <p>
                  Contact for privacy matters:{" "}
                  <Placeholder>[privacy email — to be confirmed]</Placeholder>.
                </p>
              </>
            ),
          },
          {
            heading: "Information we collect",
            body: (
              <>
                <p>
                  <strong className="text-foreground/90">
                    Information you provide:
                  </strong>{" "}
                  when account creation launches, your name and email address
                  when you register; content you create (journal entries,
                  quiz responses); and anything you send us via support.
                </p>
                <p>
                  <strong className="text-foreground/90">
                    Information stored locally:
                  </strong>{" "}
                  in the current demo, your virtual portfolio, journal entries
                  and preferences (including sound settings) are stored in
                  your browser&apos;s localStorage. This data never leaves
                  your device and we cannot access it.
                </p>
                <p>
                  <strong className="text-foreground/90">
                    Automatically collected:
                  </strong>{" "}
                  standard technical data such as IP address, browser type
                  and pages visited — once analytics are enabled, via a
                  privacy-respecting provider, with this section updated
                  accordingly.
                </p>
              </>
            ),
          },
          {
            heading: "How we use information",
            body: (
              <ul className="space-y-2.5">
                <li>• To provide and improve the Service;</li>
                <li>• To save your progress and personalise your learning path;</li>
                <li>• To respond to support requests;</li>
                <li>• To send service-related notices (never marketing without opt-in);</li>
                <li>• To enforce our Terms and prevent abuse;</li>
                <li>• To comply with legal obligations.</li>
              </ul>
            ),
          },
          {
            heading: "Legal bases (GDPR/DPDP context)",
            body: (
              <p>
                Where applicable law requires a legal basis, we process data
                on the basis of: your consent (e.g. creating an account);
                performance of a contract (delivering the Service you
                requested); our legitimate interests (securing and improving
                the Service); and legal obligations. Under India&apos;s
                Digital Personal Data Protection Act, 2023, you have rights
                over your personal data as described below.
              </p>
            ),
          },
          {
            heading: "What we do NOT do",
            body: (
              <ul className="space-y-2.5">
                <li>
                  • We do not sell, rent or trade personal information to
                  third parties.
                </li>
                <li>
                  • We do not collect financial account or payment details in
                  demo mode.
                </li>
                <li>
                  • We do not use dark patterns to trap you into data sharing.
                </li>
                <li>
                  • We do not track you across unrelated websites for
                  advertising.
                </li>
              </ul>
            ),
          },
          {
            heading: "Sharing & sub-processors",
            body: (
              <p>
                We plan to use established infrastructure providers to run
                the Service — hosting (Vercel), database and authentication
                (Supabase), payments (Razorpay, once enabled), and email
                delivery. Each provider is contractually bound to process
                data only on our instructions. A full sub-processor list will
                be published here before account creation goes live. We may
                also disclose information if legally required to do so.
              </p>
            ),
          },
          {
            heading: "Data retention",
            body: (
              <p>
                Demo data in your browser stays until you clear it or reset
                your portfolio from Settings. Once accounts launch, account
                data is retained while your account is active and for a
                reasonable period thereafter for legal and operational
                purposes. You may request deletion at any time (see Your
                rights).
              </p>
            ),
          },
          {
            heading: "Security",
            body: (
              <p>
                We use industry-standard measures — encryption in transit,
                access controls, and least-privilege practices — to protect
                information. No system is perfectly secure; if we become
                aware of a breach affecting your personal data, we will
                notify you and the relevant authorities as required by law.
              </p>
            ),
          },
          {
            heading: "Your rights",
            body: (
              <p>
                Subject to applicable law, you may request access to,
                correction of, or deletion of your personal data; withdraw
                consent; and data portability. Send requests to{" "}
                <Placeholder>[privacy email — to be confirmed]</Placeholder>.
                We respond within the timeframe required by applicable law
                (30 days for DPDP requests).
              </p>
            ),
          },
          {
            heading: "Children",
            body: (
              <p>
                InvestIQ is designed for learners aged 18 and above. We do not
                knowingly collect personal data from children. If you believe
                a minor has provided us data, contact us and we will delete
                it.
              </p>
            ),
          },
          {
            heading: "Cookies",
            body: (
              <p>
                The current demo uses localStorage (not cookies) for
                preferences and portfolio state — no cookie banner needed for
                strictly necessary storage. If we add analytics or marketing
                cookies later, this policy and a consent mechanism will be
                updated before they are set.
              </p>
            ),
          },
          {
            heading: "Changes to this policy",
            body: (
              <p>
                We will update this page when our practices change and
                revise the &ldquo;last updated&rdquo; date. Material changes
                will be highlighted prominently, and where required we will
                seek your consent again.
              </p>
            ),
          },
          {
            heading: "Contact",
            body: (
              <p>
                Privacy questions:{" "}
                <Placeholder>[privacy email — to be confirmed]</Placeholder>.
                Postal: <Placeholder>[registered address — to be confirmed]</Placeholder>.
              </p>
            ),
          },
        ]}
      />
    </PublicPage>
  );
}
