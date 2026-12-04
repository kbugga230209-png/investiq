import type { Metadata } from "next";
import { PublicPage, Placeholder } from "@/components/layout/page-hero";
import { Reveal, Stagger } from "@/components/motion/reveal";
import { Mail, MessageSquare, HelpCircle, Bug, CreditCard, Scale } from "lucide-react";

export const metadata: Metadata = {
  title: "Contact & Support",
  description:
    "Get in touch with the InvestIQ team — support, feedback, billing questions and bug reports.",
};

const channels = [
  {
    icon: Mail,
    title: "General support",
    description:
      "Questions about lessons, the simulator, or your account.",
    contact: "[support email — to be confirmed]",
    responseTime: "Typically within 1 business day",
  },
  {
    icon: CreditCard,
    title: "Billing & subscriptions",
    description:
      "Payment, renewal, cancellation and refund questions.",
    contact: "[billing email — to be confirmed]",
    responseTime: "Typically within 1 business day",
  },
  {
    icon: Bug,
    title: "Bug reports",
    description:
      "Something broken or behaving oddly? Tell us what you were doing.",
    contact: "[support email — to be confirmed]",
    responseTime: "Triaged within 2 business days",
  },
  {
    icon: Scale,
    title: "Legal & privacy",
    description:
      "Data requests, policy questions and takedown notices.",
    contact: "[legal email — to be confirmed]",
    responseTime: "Within 7 days",
  },
];

const faqs = [
  {
    q: "Is InvestIQ a stockbroker?",
    a: "No. InvestIQ is an educational platform with a virtual stock market simulator. We do not execute real trades, hold client funds, or provide investment advice.",
  },
  {
    q: "Do I need an account to try it?",
    a: "You can explore the landing page, academy preview and simulator right now without an account. Creating an account (once authentication is live) lets you save progress across devices.",
  },
  {
    q: "Is the market data real?",
    a: "No — all prices and charts in this release are clearly labelled simulated sample data. Before public launch we will source licensed market data and disclose its source and timestamps.",
  },
  {
    q: "How do I cancel a subscription?",
    a: "Once billing is active, you can cancel anytime from Subscription settings. Access continues until the end of the paid period. See the Refund & Cancellation Policy for details.",
  },
];

export default function ContactPage() {
  return (
    <PublicPage
      eyebrow="Contact & support"
      title="We're here to help."
      description="Questions, feedback, or something that isn't working — reach the team through the channels below."
    >
      {/* Contact channels */}
      <Stagger className="grid gap-5 sm:grid-cols-2" staggerDelay={0.06}>
        {channels.map((c) => (
          <div
            key={c.title}
            className="rounded-2xl border border-border bg-card p-6"
          >
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <c.icon className="size-5" strokeWidth={1.8} />
            </span>
            <h2 className="mt-4 text-base font-semibold text-foreground">
              {c.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {c.description}
            </p>
            <div className="mt-4 space-y-1.5 border-t border-border pt-4">
              <p className="text-sm">
                <span className="text-muted-foreground">Email: </span>
                <Placeholder>{c.contact}</Placeholder>
              </p>
              <p className="text-xs text-muted-foreground">
                {c.responseTime}
              </p>
            </div>
          </div>
        ))}
      </Stagger>

      {/* Placeholder notice */}
      <Reveal delay={0.1}>
        <div className="mt-8 rounded-xl border border-warning/30 bg-warning/6 p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">
              Launch checklist:
            </span>{" "}
            the email addresses above are placeholders. Provide your final
            support, billing and legal addresses and they will be replaced
            before the site goes public and before Razorpay verification.
          </p>
        </div>
      </Reveal>

      {/* FAQ */}
      <Reveal delay={0.12} className="mt-12">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
          <HelpCircle className="size-5 text-primary" />
          Frequently asked questions
        </h2>

        <div className="mt-5 space-y-3">
          {faqs.map((faq) => (
            <details
              key={faq.q}
              className="group rounded-xl border border-border bg-card px-5 py-4 [&::-webkit-details-marker]:hidden"
            >
              <summary className="flex cursor-pointer items-center justify-between gap-4 text-sm font-medium text-foreground marker:content-none">
                {faq.q}
                <span
                  aria-hidden="true"
                  className="text-muted-foreground transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      </Reveal>

      {/* Feedback CTA */}
      <Reveal delay={0.14} className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-primary/25 bg-primary/6 p-6">
          <div className="flex items-start gap-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <MessageSquare className="size-5" strokeWidth={1.8} />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Product feedback
              </h3>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
                Building something is half the job — hearing how it lands is
                the other half. Tell us what confused you, what delighted you,
                and what you expected to find.
              </p>
            </div>
          </div>
        </div>
      </Reveal>
    </PublicPage>
  );
}
