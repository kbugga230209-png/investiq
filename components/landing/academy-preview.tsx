"use client";

import Link from "next/link";
import {
  CheckCircle2,
  Lock,
  Play,
  ArrowRight,
  Clock,
  BookOpen,
  Trophy,
} from "lucide-react";
import { Reveal, Stagger } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { modules, sampleQuiz } from "@/lib/sample-data";
import { useSound } from "@/components/providers/sound-provider";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Landing-page academy preview: sample module list + an interactive
 * 1-question mini quiz so visitors can feel the product loop.
 */
export function AcademyPreview() {
  const { play } = useSound();
  const [selected, setSelected] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);

  const question = sampleQuiz[0];

  const handleSelect = (idx: number) => {
    if (revealed) return;
    setSelected(idx);
    setRevealed(true);
    play(idx === question.correctIndex ? "correct" : "incorrect");
  };

  const reset = () => {
    setSelected(null);
    setRevealed(false);
    play("click");
  };

  const previewModules = modules.slice(0, 4);

  return (
    <section id="academy" className="relative overflow-hidden py-24 sm:py-28">
      {/* Soft background wash */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse 60% 50% at 20% 50%, rgba(16,223,142,0.05), transparent 70%)",
        }}
        aria-hidden="true"
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
          {/* Copy + module list */}
          <div>
            <Reveal>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                Academy preview
              </p>
              <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                A curriculum that respects
                <br className="hidden sm:block" /> your time
              </h2>
              <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
                Six structured modules take you from &ldquo;what is a
                stock?&rdquo; to building your own portfolio plan. Every lesson
                ends with a quiz so you know it stuck.
              </p>
            </Reveal>

            <Stagger className="mt-9 space-y-3" staggerDelay={0.07}>
              {previewModules.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    "group flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors",
                    m.status === "completed"
                      ? "border-primary/25"
                      : m.status === "locked"
                        ? "border-border opacity-70"
                        : "border-border hover:border-primary/30",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-lg",
                      m.status === "completed"
                        ? "bg-primary/15 text-primary"
                        : m.status === "locked"
                          ? "bg-muted text-muted-foreground"
                          : "bg-accent text-foreground",
                    )}
                  >
                    {m.status === "completed" ? (
                      <CheckCircle2 className="size-5" />
                    ) : m.status === "locked" ? (
                      <Lock className="size-4" />
                    ) : m.status === "in-progress" ? (
                      <Play className="size-4 fill-current" />
                    ) : (
                      <BookOpen className="size-4" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="truncate text-sm font-medium text-foreground">
                        {m.title}
                      </h3>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground tnum">
                        {m.status === "completed"
                          ? "100%"
                          : m.status === "in-progress"
                            ? `${m.progressPct}%`
                            : "—"}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <BookOpen className="size-3" />
                        {m.lessons} lessons
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="size-3" />
                        {m.durationMin} min
                      </span>
                      <span className="rounded-full border border-border px-2 py-px text-[10px]">
                        {m.level}
                      </span>
                    </div>
                    {/* Progress bar */}
                    {(m.status === "in-progress" ||
                      m.status === "completed") && (
                      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-primary/70 to-primary transition-[width] duration-700"
                          style={{ width: `${m.progressPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </Stagger>

            <Reveal delay={0.15}>
              <Button asChild className="group mt-8" variant="outline">
                <Link href="/academy">
                  Browse the full academy
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </Button>
            </Reveal>
          </div>

          {/* Interactive quiz card */}
          <Reveal direction="left" delay={0.15} className="lg:sticky lg:top-24">
            <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/40">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-border bg-[#0c100e] px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-warning/15 text-warning">
                    <Trophy className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      Quiz preview
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Risk &amp; Diversification · Q1 of 5
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-medium text-primary tnum">
                  +50 coins
                </span>
              </div>

              {/* Question */}
              <div className="px-6 py-6">
                <p className="text-[15px] font-medium leading-snug text-foreground">
                  {question.question}
                </p>

                <div className="mt-5 space-y-2.5">
                  {question.options.map((option, idx) => {
                    const isCorrect = idx === question.correctIndex;
                    const isSelected = selected === idx;
                    let optionStyle =
                      "border-border bg-background hover:border-primary/40 hover:bg-accent/50";
                    if (revealed && isCorrect)
                      optionStyle = "border-positive/60 bg-positive/10";
                    else if (revealed && isSelected && !isCorrect)
                      optionStyle = "border-negative/60 bg-negative/10";
                    else if (revealed)
                      optionStyle = "border-border bg-background opacity-55";

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelect(idx)}
                        disabled={revealed}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all duration-200",
                          optionStyle,
                          !revealed &&
                            "cursor-pointer focus-visible:outline-2 focus-visible:outline-ring",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-6 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-medium",
                            revealed && isCorrect
                              ? "border-positive bg-positive text-background"
                              : revealed && isSelected
                                ? "border-negative bg-negative text-background"
                                : "border-border text-muted-foreground",
                          )}
                        >
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="flex-1 text-foreground/90">
                          {option}
                        </span>
                        {revealed && isCorrect && (
                          <CheckCircle2 className="size-4 shrink-0 text-positive" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Explanation / result */}
                {revealed && (
                  <div
                    className={cn(
                      "mt-5 rounded-xl border px-4 py-3.5 text-sm leading-relaxed",
                      selected === question.correctIndex
                        ? "border-positive/40 bg-positive/8 text-foreground"
                        : "border-negative/40 bg-negative/8 text-foreground",
                    )}
                  >
                    <p className="mb-1 font-medium">
                      {selected === question.correctIndex
                        ? "Correct!"
                        : "Not quite — here's why:"}
                    </p>
                    <p className="text-muted-foreground">
                      {question.explanation}
                    </p>
                    <button
                      type="button"
                      onClick={reset}
                      className="mt-2.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Try another answer
                    </button>
                  </div>
                )}

                {!revealed && (
                  <p className="mt-5 text-xs text-muted-foreground">
                    Pick an answer to see instant feedback — this is how every
                    lesson quiz works.
                  </p>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-border bg-[#0c100e]/60 px-6 py-3.5">
                <div className="flex gap-1" role="group" aria-label="Quiz progress">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span
                      key={n}
                      className={cn(
                        "h-1.5 rounded-full transition-all",
                        n === 1 ? "w-6 bg-primary" : "w-4 bg-muted",
                      )}
                    />
                  ))}
                </div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Interactive demo
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
