import type { Metadata } from "next";
import { PublicPage, LegalContent } from "@/components/layout/page-hero";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description:
    "Terms of use for InvestIQ — an educational platform and virtual stock market simulator. No real-money trading.",
};

export default function TermsPage() {
  return (
    <PublicPage
      eyebrow="Legal"
      title="Terms & Conditions"
      description="The agreement between you and InvestIQ for using the platform — written to be read, not skimmed past."
    >
      <LegalContent
        updated="4 December 2026 (draft)"
        sections={[
          {
            heading: "Acceptance of terms",
            body: (
              <p>
                By accessing or using InvestIQ (the &ldquo;Service&rdquo;),
                you agree to be bound by these Terms &amp; Conditions. If you
                do not agree, please do not use the Service. These Terms
                apply to all visitors and users of the platform.
              </p>
            ),
          },
          {
            heading: "What InvestIQ is — and is not",
            body: (
              <>
                <p>
                  InvestIQ is an{" "}
                  <strong className="text-foreground/90">
                    educational platform and virtual stock market simulator
                  </strong>
                  . It is expressly NOT:
                </p>
                <ul className="space-y-2.5">
                  <li>• a stockbroker or exchange member;</li>
                  <li>• an investment adviser or research analyst;</li>
                  <li>• a SEBI-registered entity of any kind;</li>
                  <li>
                    • a platform for executing real securities transactions;
                  </li>
                  <li>• a source of guaranteed or promised returns.</li>
                </ul>
                <p>
                  No real securities are purchased, sold, or held through
                  InvestIQ. All trades use virtual currency with no monetary
                  value.
                </p>
              </>
            ),
          },
          {
            heading: "Educational disclaimer",
            body: (
              <p>
                All content — lessons, quizzes, simulated market data, sample
                portfolios, journal prompts and challenge results — is
                provided for{" "}
                <strong className="text-foreground/90">
                  educational purposes only
                </strong>
                . It does not constitute investment advice, a recommendation,
                or an offer or solicitation to buy or sell any security.
                Simulated performance does not indicate real-world results.
                Investing involves risk, including possible loss of capital.
                Always conduct your own research and consider consulting a
                SEBI-registered investment adviser before investing real
                money.
              </p>
            ),
          },
          {
            heading: "Accounts & eligibility",
            body: (
              <p>
                The Service is intended for individuals aged 18 or older. When
                account creation launches, you must provide accurate
                information and keep your credentials confidential. You are
                responsible for activity under your account. One person may
                hold only one account unless we expressly permit otherwise.
              </p>
            ),
          },
          {
            heading: "Virtual currency",
            body: (
              <p>
                Virtual currency, IQ Coins and any portfolio balances in the
                simulator have{" "}
                <strong className="text-foreground/90">
                  no real-world value
                </strong>
                . They cannot be exchanged for money, goods, services or any
                other consideration. We may adjust, reset or remove virtual
                balances at any time, including for demo maintenance or to
                correct errors.
              </p>
            ),
          },
          {
            heading: "Acceptable use",
            body: (
              <ul className="space-y-2.5">
                <li>• Do not attempt to probe, disrupt or reverse-engineer the Service;</li>
                <li>• Do not use automated systems to access the Service without permission;</li>
                <li>• Do not impersonate others or misrepresent your identity;</li>
                <li>• Do not upload malicious content or attempt to circumvent security;</li>
                <li>
                  • Do not use the Service for any unlawful purpose or to
                  provide investment advice to others based on its content;
                </li>
                <li>• Do not resell or commercially exploit Service content without consent.</li>
              </ul>
            ),
          },
          {
            heading: "Subscriptions & payment",
            body: (
              <p>
                Core features are free. Paid plans (&ldquo;InvestIQ
                Plus&rdquo;) will be offered at ₹50/month or ₹499/year once
                payment processing is activated through Razorpay.{" "}
                <strong className="text-foreground/90">
                  Billing is not currently active
                </strong>
                ; the Service does not collect payments at this time. When
                activated: subscriptions renew automatically unless cancelled
                before renewal; you may cancel anytime and retain access until
                the end of the paid period; refunds are governed by the{" "}
                <a
                  href="/refund-policy"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Refund &amp; Cancellation Policy
                </a>
                . Prices include applicable taxes unless stated otherwise.
              </p>
            ),
          },
          {
            heading: "Intellectual property",
            body: (
              <p>
                The Service — including its design, lesson content, software,
                logos and branding — is owned by InvestIQ and protected by
                applicable intellectual property laws. We grant you a limited,
                non-exclusive, non-transferable licence to use the Service
                for personal, non-commercial learning. Course material may
                not be reproduced or redistributed without permission.
              </p>
            ),
          },
          {
            heading: "Third-party services",
            body: (
              <p>
                The Service may link to or integrate third-party services
                (e.g. payment processors, data providers). Their terms and
                privacy policies govern your use of those services. We are
                not responsible for third-party content or availability.
              </p>
            ),
          },
          {
            heading: "Disclaimers & limitation of liability",
            body: (
              <p>
                The Service is provided &ldquo;as is&rdquo; and &ldquo;as
                available&rdquo; without warranties of any kind, express or
                implied, including accuracy, reliability or fitness for a
                particular purpose. To the maximum extent permitted by law,
                InvestIQ shall not be liable for any indirect, incidental,
                special or consequential damages arising from your use of the
                Service. Our aggregate liability shall not exceed the amount
                you paid us in the twelve months preceding the claim, or ₹500
                if you have paid nothing. Nothing in these Terms excludes
                liability that cannot be excluded under applicable law.
              </p>
            ),
          },
          {
            heading: "Indemnity",
            body: (
              <p>
                You agree to indemnify and hold harmless InvestIQ and its
                operators from claims arising out of your misuse of the
                Service or your violation of these Terms.
              </p>
            ),
          },
          {
            heading: "Termination",
            body: (
              <p>
                We may suspend or terminate access if you breach these Terms,
                or where required for legal, security or operational reasons.
                You may stop using the Service at any time. Provisions that
                by their nature should survive termination (including
                disclaimers and liability limits) survive it.
              </p>
            ),
          },
          {
            heading: "Governing law & disputes",
            body: (
              <p>
                These Terms are governed by the laws of India. Exclusive
                jurisdiction lies with the courts at the registered office of
                the operating entity — the jurisdiction city will be
                confirmed and published before launch — subject to applicable
                consumer dispute resolution mechanisms. We encourage you to
                contact us first — most issues resolve quickly with a
                conversation.
              </p>
            ),
          },
          {
            heading: "Changes to these Terms",
            body: (
              <p>
                We may update these Terms as the Service evolves. Material
                changes will be announced prominently. Continued use after
                changes take effect constitutes acceptance of the revised
                Terms.
              </p>
            ),
          },
          {
            heading: "Contact",
            body: (
              <p>
                Questions about these Terms: a legal contact address will be
                published here before launch.
              </p>
            ),
          },
        ]}
      />
    </PublicPage>
  );
}
