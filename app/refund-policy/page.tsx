import type { Metadata } from "next";
import { PublicPage, LegalContent } from "@/components/layout/page-hero";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
  description:
    "InvestIQ refund and cancellation policy — how subscription cancellations, renewals and refunds work.",
};

export default function RefundPolicyPage() {
  return (
    <PublicPage
      eyebrow="Legal"
      title="Refund & Cancellation Policy"
      description="Clear rules for cancelling a subscription and what happens when you do — no small print games."
    >
      <LegalContent
        updated="4 December 2026 (draft)"
        sections={[
          {
            heading: "Scope",
            body: (
              <>
                <p>
                  This policy applies to paid InvestIQ Plus subscriptions.
                  <strong className="text-foreground/90">
                    {" "}
                    No payments are currently collected
                  </strong>{" "}
                  — subscription billing activates only after our payment
                  provider account is approved and configured. This policy
                  governs once billing goes live.
                </p>
                <p>
                  The Free plan requires no payment and can be discontinued at
                  any time without a refund process.
                </p>
              </>
            ),
          },
          {
            heading: "Cancelling your subscription",
            body: (
              <ul className="space-y-2.5">
                <li>
                  • You may cancel anytime from{" "}
                  <strong className="text-foreground/90">
                    Settings → Subscription
                  </strong>{" "}
                  (once billing is live).
                </li>
                <li>
                  • Cancellation stops future auto-renewals — you will not be
                  charged again.
                </li>
                <li>
                  • Your Plus access continues until the end of the period
                  you already paid for; after that your account moves to the
                  Free plan.
                </li>
                <li>
                  • Cancellation is immediate in effect (no call required,
                  no retention hoops).
                </li>
              </ul>
            ),
          },
          {
            heading: "Auto-renewal disclosure",
            body: (
              <p>
                <strong className="text-foreground/90">
                  Billing is not active yet.
                </strong>{" "}
                Once subscription billing goes live, paid subscriptions will
                renew automatically at the price and frequency shown at
                checkout (₹50/month or ₹499/year) unless cancelled before the
                renewal date. When billing activates, we will send reminder
                emails before renewals where required by law, and you can
                turn off auto-renewal at any time by cancelling.
              </p>
            ),
          },
          {
            heading: "Refunds",
            body: (
              <>
                <p>
                  Our default position is straightforward:
                </p>
                <ul className="space-y-2.5">
                  <li>
                    • <strong className="text-foreground/90">Monthly plans:</strong>{" "}
                    because of the low price and immediate access, monthly
                    payments are non-refundable once the billing period
                    begins — cancel before renewal to avoid the next charge.
                  </li>
                  <li>
                    • <strong className="text-foreground/90">Annual plans:</strong>{" "}
                    you may request a full refund within 7 days of the
                    original purchase if you have not derived substantial
                    benefit from Plus features. After 7 days, refunds are
                    pro-rated for whole unused months at our discretion.
                  </li>
                  <li>
                    • <strong className="text-foreground/90">Technical faults:</strong>{" "}
                    if a billing error or extended service outage prevented
                    your use, we will refund the affected period in full.
                  </li>
                  <li>
                    • <strong className="text-foreground/90">Duplicate charges:</strong>{" "}
                    refunded in full, no questions.
                  </li>
                </ul>
                <p>
                  Refunds are returned to the original payment method within
                  5–10 business days of approval (processor timelines may
                  vary).
                </p>
              </>
            ),
          },
          {
            heading: "How to request a refund",
            body: (
              <p>
                When billing is active, email the billing address published
                on this page, from the address on your account, with: your
                registered email, payment reference/date, and a brief reason.
                We acknowledge within 2 business days and decide within 7
                business days.
              </p>
            ),
          },
          {
            heading: "Chargebacks",
            body: (
              <p>
                Please contact us first — almost everything is solvable
                faster directly. Unwarranted chargebacks may result in
                account suspension while the dispute is resolved with the
                payment processor.
              </p>
            ),
          },
          {
            heading: "Price changes",
            body: (
              <p>
                We may change prices with at least 30 days&apos; notice
                before your next renewal. Existing subscriptions keep their
                price until the renewal date; if you decline a price change,
                you may cancel without penalty before it takes effect.
              </p>
            ),
          },
          {
            heading: "Service discontinuation",
            body: (
              <p>
                If InvestIQ Plus is ever discontinued while you hold an
                active paid subscription, we will refund the unused portion
                of your payment on a pro-rata basis.
              </p>
            ),
          },
          {
            heading: "Statutory rights",
            body: (
              <p>
                Nothing in this policy limits your rights under the Consumer
                Protection Act, 2019 or other applicable consumer protection
                laws. Where those rights conflict with this policy, the law
                prevails.
              </p>
            ),
          },
          {
            heading: "Contact",
            body: (
              <p>
                Billing and support contact addresses will be published on
                this page before launch.
              </p>
            ),
          },
        ]}
      />
    </PublicPage>
  );
}
