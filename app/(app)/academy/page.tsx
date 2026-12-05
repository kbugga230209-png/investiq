"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Lock,
  Play,
  Clock,
  Trophy,
  Target,
} from "lucide-react";
import { LessonView } from "@/components/academy/lesson-view";
import { Reveal, Stagger } from "@/components/motion/reveal";
import {
  modules,
  performanceStats,
  sampleAcademyStats,
  type LessonModule,
} from "@/lib/sample-data";
import {
  canOpenModule,
  completedLessons,
  overallModuleProgress,
  totalLessons,
} from "@/lib/academy";
import { useSound } from "@/components/providers/sound-provider";
import { getAcademyProgress, saveAcademyProgress } from "@/lib/persistence";
import { cn } from "@/lib/utils";

export default function AcademyPage() {
  const { play } = useSound();
  const [activeModule, setActiveModule] = useState<LessonModule | null>(null);
  // Session progress overlay — quiz passes mark modules complete (sample
  // base values come from lib/sample-data; everything displayed derives here).
  const [progress, setProgress] = useState<
    Record<string, { progressPct: number; status: LessonModule["status"] }>
  >(() =>
    Object.fromEntries(
      modules.map((m) => [m.id, { progressPct: m.progressPct, status: m.status }]),
    ),
  );

  // Hydrate persisted progress from IndexedDB after mount (seed first → no
  // hydration mismatch; stored rows override the sample baseline).
  useEffect(() => {
    let cancelled = false;
    getAcademyProgress()
      .then((stored) => {
        if (cancelled || Object.keys(stored).length === 0) return;
        setProgress((prev) => ({ ...prev, ...stored }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const synced = modules.map((m) => ({ ...m, ...progress[m.id] }));
  const overallProgress = overallModuleProgress(synced);

  if (activeModule) {
    return (
      <div className="px-4 py-8 sm:px-6 lg:px-8">
        <LessonView
          module={activeModule}
          onExit={() => setActiveModule(null)}
          onComplete={() => {
            play("success");
            const id = activeModule.id;
            setProgress((prev) => ({
              ...prev,
              [id]: { progressPct: 100, status: "completed" },
            }));
            void saveAcademyProgress(id, { progressPct: 100, status: "completed" }).catch(
              () => {},
            );
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Academy
              <span className="rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-warning">
                Sample curriculum
              </span>
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Structured modules from first principles to portfolio
              construction.
            </p>
          </div>
          <div className="flex items-center gap-5">
            <div className="text-right">
              <p className="font-mono text-2xl font-semibold text-primary tnum">
                {overallProgress}%
              </p>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Overall progress
              </p>
            </div>
          </div>
        </div>

        {/* Overall progress bar */}
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-gradient-to-r from-primary/70 to-primary transition-[width] duration-1000"
            style={{ width: `${overallProgress}%` }}
          />
        </div>
      </Reveal>

      {/* Stats strip */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          {
            icon: BookOpen,
            label: "Lessons completed (sample progress)",
            value: `${completedLessons(synced)} / ${totalLessons(synced)}`,
          },
          {
            icon: Target,
            label: "Average quiz score (sample cohort)",
            value: `${sampleAcademyStats.avgQuizScore}%`,
          },
          {
            icon: Trophy,
            label: "Coins earned (sample)",
            value: performanceStats.coins.toLocaleString("en-IN"),
          },
        ].map((s, i) => (
          <Reveal key={s.label} delay={i * 0.06}>
            <div className="flex items-center gap-4 rounded-xl border border-border bg-card px-5 py-4">
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <s.icon className="size-5" strokeWidth={1.8} />
              </span>
              <div>
                <p className="font-mono text-lg font-semibold text-foreground tnum">
                  {s.value}
                </p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>

      {/* Modules */}
      <Stagger className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3" staggerDelay={0.07}>
        {synced.map((m) => {
          const locked = m.status === "locked";
          const inProgress = m.status === "in-progress";
          const completed = m.status === "completed";
          const canOpen = canOpenModule(m);

          return (
            <button
              key={m.id}
              type="button"
              disabled={!canOpen}
              onClick={() => {
                if (!canOpen) return;
                play("click");
                setActiveModule(m);
              }}
              className={cn(
                "group relative flex h-full flex-col rounded-2xl border bg-card p-6 text-left transition-all duration-300",
                locked
                  ? "cursor-not-allowed border-border opacity-60"
                  : completed
                    ? "border-primary/30 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[0_16px_48px_-24px_rgba(16,223,142,0.4)]"
                    : "border-border hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_16px_48px_-24px_rgba(16,223,142,0.35)]",
                  "focus-visible:outline-2 focus-visible:outline-ring",
              )}
            >
              {/* Status badge */}
              <div className="flex items-start justify-between gap-3">
                <span
                  className={cn(
                    "flex size-11 items-center justify-center rounded-xl",
                    completed
                      ? "bg-primary/15 text-primary"
                      : locked
                        ? "bg-muted text-muted-foreground"
                        : inProgress
                          ? "bg-warning/12 text-warning"
                          : "bg-accent text-foreground",
                  )}
                >
                  {completed ? (
                    <CheckCircle2 className="size-5" />
                  ) : locked ? (
                    <Lock className="size-4.5" />
                  ) : inProgress ? (
                    <Play className="size-4.5 fill-current" />
                  ) : (
                    <BookOpen className="size-5" strokeWidth={1.8} />
                  )}
                </span>
                <span className="rounded-full border border-border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  {m.level}
                </span>
              </div>

              <h2 className="mt-4 text-base font-semibold text-foreground">
                {m.title}
              </h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                {m.description}
              </p>

              {/* Topics */}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {m.topics.slice(0, 3).map((t) => (
                  <span
                    key={t}
                    className="rounded-md bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
                  >
                    {t}
                  </span>
                ))}
                {m.topics.length > 3 && (
                  <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                    +{m.topics.length - 3}
                  </span>
                )}
              </div>

              {/* Meta + progress */}
              <div className="mt-5 border-t border-border pt-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <BookOpen className="size-3.5" />
                      {m.lessons}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="size-3.5" />
                      {m.durationMin} min
                    </span>
                  </span>
                  <span
                    className={cn(
                      "font-medium",
                      completed
                        ? "text-positive"
                        : inProgress
                          ? "text-warning"
                          : "text-muted-foreground",
                    )}
                  >
                    {completed
                      ? "Completed"
                      : inProgress
                        ? `${m.progressPct}%`
                        : locked
                          ? "Locked"
                          : "Start →"}
                  </span>
                </div>

                {(inProgress || completed) && (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-primary/70 to-primary"
                      style={{ width: `${m.progressPct}%` }}
                    />
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </Stagger>

      <Reveal delay={0.15}>
        <div className="mt-8 rounded-xl border border-border bg-[#0c100e] p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">
              About this demo:
            </span>{" "}
            Modules 1–3 are available to preview in this environment. Full
            lesson content for all six modules, progress sync across devices,
            and completion certificates are part of the complete academy
            release.
          </p>
        </div>
      </Reveal>
    </div>
  );
}
