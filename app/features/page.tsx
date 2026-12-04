import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/layout/page-hero";
import { Reveal, Stagger } from "@/components/motion/reveal";
import {
  GraduationCap,
  CandlestickChart,
  PieChart,
  FlaskConical,
  NotebookPen,
  ShieldAlert,
  Target,
  BadgeCheck,
  BarChart3,
  Bell,
  Globe,
  Lock,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Explore every InvestIQ feature: investing academy, virtual stock market, portfolio tracking, analysis lab, journal, risk tools and challenges.",
};

interface FeatureRow {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  status: "Live" | "Preview" | "Planned";
  points: string[];
}

const featureGroups: FeatureRow[] = [
  {
    icon: GraduationCap,
    title: "Structured investing academy",
    status: "Live",
    points: [
      "Six progressive modules from foundations to portfolio construction",
      "Short lessons designed for beginners — no assumed knowledge",
      "Instant-feedback quizzes after every lesson",
      "Progress tracking with per-module completion states",
      "Full lesson content expanding through the academy roadmap",
    ],
  },
  {
    icon: CandlestickChart,
    title: "Virtual stock market simulator",
    status: "Live",
    points: [
      "₹1,00,000 virtual currency to start — no real money ever",
      "Searchable stock universe with candlestick and line charts",
      "Functional buy/sell order ticket with balance validation",
      "Realistic simulated price action and portfolio impact",
      "Trade history persisted locally in your browser",
    ],
  },
  {
    icon: PieChart,
    title: "Portfolio tracking",
    status: "Live",
    points: [
      "Holdings, allocation and cash at a glance",
      "Unrealised P&L with per-position breakdown",
      "30-day performance chart and sector allocation donut",
      "Full transaction ledger with filters",
    ],
  },
  {
    icon: FlaskConical,
    title: "Stock analysis laboratory",
    status: "Preview",
    points: [
      "Valuation metrics: P/E, 52-week range, market cap",
      "Company profiles with sector context",
      "Side-by-side comparison views (roadmap)",
      "Will be powered by a licensed market data provider before launch",
    ],
  },
  {
    icon: NotebookPen,
    title: "Investment journal",
    status: "Live",
    points: [
      "Record the thesis behind every decision",
      "Tag your mindset (confident, anxious, fearful…)",
      "Review entries against outcomes to spot behavioural patterns",
      "Entries stored locally in this demo",
    ],
  },
  {
    icon: ShieldAlert,
    title: "Risk management tools",
    status: "Preview",
    points: [
      "Concentration warnings across holdings",
      "Position-size guidance in the simulator (roadmap)",
      "Drawdown tracking on your virtual equity curve",
    ],
  },
  {
    icon: Target,
    title: "Learning challenges",
    status: "Live",
    points: [
      "Time-boxed goals that build consistent habits",
      "Difficulty tiers with IQ Coin rewards",
      "Progress tracked across completed lessons and trades",
    ],
  },
  {
    icon: BarChart3,
    title: "Performance analytics",
    status: "Preview",
    points: [
      "Win rate, trade count and market percentile",
      "Return vs. invested breakdown",
      "Deeper cohort and risk-adjusted metrics on the roadmap",
    ],
  },
  {
    icon: BadgeCheck,
    title: "Achievements & rewards",
    status: "Planned",
    points: [
      "IQ Coins for completed lessons, quizzes and challenges",
      "Achievement badges with unlock notifications (sound optional)",
      "Leaderboards among learners (opt-in, planned)",
    ],
  },
  {
    icon: Bell,
    title: "Notifications",
    status: "Planned",
    points: [
      "Challenge deadline reminders",
      "Lesson streak nudges",
      "Browser and email channels — will require your explicit opt-in",
    ],
  },
  {
    icon: Globe,
    title: "Accounts & cloud sync",
    status: "Planned",
    points: [
      "Email sign-in via Supabase authentication",
      "Progress synced across devices",
      "Account deletion controls per our Privacy Policy",
    ],
  },
  {
    icon: Lock,
    title: "Subscription billing",
    status: "Planned",
    points: [
      "InvestIQ Plus: ₹50/month or ₹499/year",
      "Secure checkout via Razorpay after account approval",
      "Manage plan, renewal and cancellation from your account",
    ],
  },
];

const statusStyles = {
  Live: "border-positive/40 bg-positive/10 text-positive",
  Preview: "border-warning/40 bg-warning/10 text-warning",
  Planned: "border-border bg-muted text-muted-foreground",
};

export default function FeaturesPage() {
  return (
    <PublicPage
      eyebrow="Features"
      title="One platform: learn it, practise it, master it."
      description="Every InvestIQ feature maps to a single loop — understand a concept, apply it in the simulator, and review how you did. Here's the complete picture, including what's live today and what's coming."
    >
      <Stagger className="grid gap-5 sm:grid-cols-2" staggerDelay={0.05}>
        {featureGroups.map((f) => (
          <div
            key={f.title}
            className="flex flex-col rounded-2xl border border-border bg-card p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <f.icon className="size-5" strokeWidth={1.8} />
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${statusStyles[f.status]}`}
              >
                {f.status}
              </span>
            </div>

            <h2 className="mt-4 text-base font-semibold text-foreground">
              {f.title}
            </h2>

            <ul className="mt-3 flex-1 space-y-2.5">
              {f.points.map((p) => (
                <li
                  key={p}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground"
                >
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/70"
                    aria-hidden="true"
                  />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Stagger>

      <Reveal delay={0.1}>
        <div className="mt-10 rounded-2xl border border-border bg-[#0c100e] p-6 sm:p-8">
          <h2 className="text-base font-semibold text-foreground">
            Status legend
          </h2>
          <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="rounded-full border border-positive/40 bg-positive/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-positive">
                Live
              </span>
              Fully working in this release
            </span>
            <span className="flex items-center gap-2">
              <span className="rounded-full border border-warning/40 bg-warning/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-warning">
                Preview
              </span>
              Partially implemented — clearly marked in-product
            </span>
            <span className="flex items-center gap-2">
              <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Planned
              </span>
              On the roadmap — no pretend buttons
            </span>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
            We label status honestly everywhere in the product. If something
            isn&apos;t built yet, it says so.{" "}
            <Link
              href="/pricing"
              className="text-primary underline-offset-4 hover:underline"
            >
              See what&apos;s included in each plan
            </Link>
            .
          </p>
        </div>
      </Reveal>
    </PublicPage>
  );
}
