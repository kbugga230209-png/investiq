import type { Metadata } from "next";
import Link from "next/link";
import {
  PublicPage,
  Placeholder,
} from "@/components/layout/page-hero";
import { Reveal, Stagger } from "@/components/motion/reveal";
import {
  GraduationCap,
  CandlestickChart,
  ShieldCheck,
  HeartHandshake,
  Target,
  Eye,
} from "lucide-react";

export const metadata: Metadata = {
  title: "About",
  description:
    "InvestIQ is a financial education and virtual stock market platform that helps beginners learn investing without risking real money.",
};

const values = [
  {
    icon: GraduationCap,
    title: "Education first",
    description:
      "Every feature exists to teach something. We optimise for understanding, not engagement metrics.",
  },
  {
    icon: ShieldCheck,
    title: "Safety by design",
    description:
      "No real money means no real losses. Beginners can make mistakes here — which is exactly where mistakes belong.",
  },
  {
    icon: Eye,
    title: "Radical transparency",
    description:
      "Simulated data is always labelled. Our limitations are stated plainly, not buried in footnotes.",
  },
  {
    icon: HeartHandshake,
    title: "Honest incentives",
    description:
      "We don't sell courses through fear, promise returns, or gamify recklessness. Slow, steady learning wins.",
  },
  {
    icon: Target,
    title: "Process over predictions",
    description:
      "We teach frameworks for decision-making — not stock tips. Nobody can predict markets; anyone can improve their process.",
  },
  {
    icon: CandlestickChart,
    title: "Realism where it matters",
    description:
      "The simulator mirrors real market mechanics so lessons transfer — while stakes stay firmly virtual.",
  },
];

export default function AboutPage() {
  return (
    <PublicPage
      eyebrow="About InvestIQ"
      title="We teach investing the way it should be learned — safely."
      description="InvestIQ combines a structured curriculum with a realistic virtual market, so beginners build skill and confidence before ever risking a rupee."
    >
      {/* Mission */}
      <Reveal>
        <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Our mission
          </h2>
          <div className="mt-4 space-y-4 text-sm leading-relaxed text-muted-foreground">
            <p>
              Most people learn to invest the expensive way: with their own
              money. They open a brokerage account, hear about a &ldquo;hot
              stock&rdquo;, watch it fall, and conclude investing is
              gambling. InvestIQ exists to break that pattern.
            </p>
            <p>
              We give beginners a structured path — learn a concept, prove you
              understand it, then practise it with virtual currency in a
              simulated market. By the time real money is on the table, the
              emotions are familiar and the process is proven.
            </p>
            <p className="text-foreground/85">
              InvestIQ is an{" "}
              <strong className="text-foreground">
                educational platform and market simulator
              </strong>
              . We are not a stockbroker, exchange member, or investment
              adviser, and we never handle real funds or securities.
            </p>
          </div>
        </section>
      </Reveal>

      {/* Values */}
      <Reveal delay={0.08} className="mt-10">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          What we stand for
        </h2>
      </Reveal>

      <Stagger className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" staggerDelay={0.06}>
        {values.map((v) => (
          <div
            key={v.title}
            className="rounded-2xl border border-border bg-card p-5"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <v.icon className="size-5" strokeWidth={1.8} />
            </span>
            <h3 className="mt-4 text-sm font-semibold text-foreground">
              {v.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {v.description}
            </p>
          </div>
        ))}
      </Stagger>

      {/* Who we are — placeholders for client confirmation */}
      <Reveal delay={0.1} className="mt-10">
        <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Who runs InvestIQ
          </h2>
          <div className="mt-4 space-y-3.5 text-sm leading-relaxed text-muted-foreground">
            <p>
              InvestIQ is operated by{" "}
              <Placeholder>
                [Legal entity name — to be confirmed]
              </Placeholder>
              , a company incorporated in India with its registered office at{" "}
              <Placeholder>[Registered address — to be confirmed]</Placeholder>.
            </p>
            <p>
              Contact:{" "}
              <Placeholder>[support email — to be confirmed]</Placeholder> ·
              Phone: <Placeholder>[phone — to be confirmed]</Placeholder>
            </p>
            <p className="text-xs text-muted-foreground/80">
              The details above are placeholders pending confirmation and will
              be completed before public launch and payment-provider
              verification.
            </p>
          </div>
        </section>
      </Reveal>

      {/* CTA */}
      <Reveal delay={0.12} className="mt-10">
        <div className="rounded-2xl border border-primary/25 bg-primary/6 p-6 text-center sm:p-8">
          <h2 className="text-lg font-semibold text-foreground">
            Ready to start learning?
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Create a free account and make your first simulated trade in
            under five minutes.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              href="/sign-up"
              className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Get started free
            </Link>
            <Link
              href="/pricing"
              className="inline-flex h-10 items-center rounded-lg border border-border px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              View pricing
            </Link>
          </div>
        </div>
      </Reveal>
    </PublicPage>
  );
}
