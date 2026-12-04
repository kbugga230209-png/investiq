"use client";

import {
  Trophy,
  Coins,
  Clock,
  Lock,
  CheckCircle2,
  Flame,
  Target,
} from "lucide-react";
import { Reveal, Stagger } from "@/components/motion/reveal";
import { challenges } from "@/lib/sample-data";
import { useSound } from "@/components/providers/sound-provider";
import { cn } from "@/lib/utils";

const difficultyStyles = {
  Easy: "border-positive/40 bg-positive/10 text-positive",
  Medium: "border-warning/40 bg-warning/10 text-warning",
  Hard: "border-negative/40 bg-negative/10 text-negative",
};

export default function ChallengesPage() {
  const { play } = useSound();
  const completed = challenges.filter((c) => c.status === "completed");
  const active = challenges.filter((c) => c.status === "active");
  const locked = challenges.filter((c) => c.status === "locked");

  const totalCoins = completed.reduce((s, c) => s + c.rewardCoins, 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Learning challenges
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Time-boxed goals that turn practice into habits — earn IQ Coins
              along the way.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="rounded-xl border border-warning/30 bg-warning/8 px-4 py-2.5 text-center">
              <p className="flex items-center justify-center gap-1.5 font-mono text-lg font-semibold text-warning tnum">
                <Coins className="size-4" />
                {totalCoins.toLocaleString("en-IN")}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Coins earned
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card px-4 py-2.5 text-center">
              <p className="font-mono text-lg font-semibold text-foreground tnum">
                {completed.length}/{challenges.length}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Completed
              </p>
            </div>
          </div>
        </div>
      </Reveal>

      {/* Active challenges */}
      <Reveal delay={0.08} className="mt-8">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <Flame className="size-4 text-primary" />
          Active now
        </h2>
      </Reveal>

      <Stagger className="mt-4 grid gap-5 sm:grid-cols-2" staggerDelay={0.08}>
        {active.map((c) => (
          <div
            key={c.id}
            className="relative overflow-hidden rounded-2xl border border-primary/30 bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[0_16px_48px_-24px_rgba(16,223,142,0.35)]"
          >
            <div
              className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full blur-3xl"
              style={{ background: "rgba(16,223,142,0.1)" }}
              aria-hidden="true"
            />
            <div className="relative flex items-start justify-between gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
                <Target className="size-5" strokeWidth={1.8} />
              </span>
              <div className="flex gap-1.5">
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                    difficultyStyles[c.difficulty],
                  )}
                >
                  {c.difficulty}
                </span>
                <span className="flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2.5 py-0.5 text-[10px] font-semibold text-warning">
                  <Coins className="size-3" />
                  {c.rewardCoins}
                </span>
              </div>
            </div>

            <h3 className="relative mt-4 text-base font-semibold text-foreground">
              {c.title}
            </h3>
            <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">
              {c.description}
            </p>

            <div className="relative mt-5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Progress</span>
                <span className="font-mono font-medium text-foreground tnum">
                  {c.progressPct}%
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary/70 to-primary transition-[width] duration-700"
                  style={{ width: `${c.progressPct}%` }}
                />
              </div>
              <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Clock className="size-3.5" />
                {c.deadline}
              </p>
            </div>
          </div>
        ))}
      </Stagger>

      {/* Completed */}
      <Reveal delay={0.1} className="mt-9">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <CheckCircle2 className="size-4 text-positive" />
          Completed
        </h2>
      </Reveal>

      <Stagger className="mt-4 space-y-3" staggerDelay={0.06}>
        {completed.map((c) => (
          <div
            key={c.id}
            className="flex flex-wrap items-center gap-4 rounded-xl border border-positive/25 bg-positive/5 px-5 py-4"
          >
            <span className="flex size-10 items-center justify-center rounded-lg bg-positive/15 text-positive">
              <CheckCircle2 className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">{c.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {c.description}
              </p>
            </div>
            <span className="flex items-center gap-1 font-mono text-sm font-semibold text-warning tnum">
              <Coins className="size-4" />+{c.rewardCoins}
            </span>
          </div>
        ))}
      </Stagger>

      {/* Locked */}
      {locked.length > 0 && (
        <>
          <Reveal delay={0.1} className="mt-9">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              <Lock className="size-4" />
              Upcoming
            </h2>
          </Reveal>

          <Stagger className="mt-4 space-y-3" staggerDelay={0.06}>
            {locked.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card px-5 py-4 opacity-65"
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Lock className="size-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {c.title}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {c.description}
                  </p>
                </div>
                <span className="flex items-center gap-1 font-mono text-sm text-muted-foreground tnum">
                  <Trophy className="size-4" />+{c.rewardCoins}
                </span>
              </div>
            ))}
          </Stagger>
        </>
      )}

      <Reveal delay={0.15}>
        <div className="mt-8 rounded-xl border border-border bg-[#0c100e] p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Demo note: </span>
            Challenge progress in this environment is sample data. In the full
            product, progress updates automatically as you complete lessons,
            quizzes and simulated trades.
          </p>
        </div>
      </Reveal>
    </div>
  );
}
