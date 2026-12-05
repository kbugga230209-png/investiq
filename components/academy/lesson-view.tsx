"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  BookOpen,
  Clock,
  XCircle,
  Trophy,
} from "lucide-react";
import { useSound } from "@/components/providers/sound-provider";
import { quizzes, type LessonModule } from "@/lib/sample-data";
import { gradeQuiz, QUIZ_PASS_PCT } from "@/lib/academy";
import { usePortfolio } from "@/components/providers/portfolio-provider";
import { recordQuizAttempt } from "@/lib/persistence";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface LessonViewProps {
  module: LessonModule;
  onExit: () => void;
  onComplete: () => void;
}

type Phase = "reading" | "quiz" | "done";

/**
 * Lesson reader + quiz flow. Fully functional client-side:
 * content → questions with instant feedback → completion summary with SFX.
 */
export function LessonView({ module, onExit, onComplete }: LessonViewProps) {
  const { play } = useSound();
  const { reward } = usePortfolio();
  const [phase, setPhase] = useState<Phase>("reading");
  const [qIndex, setQIndex] = useState(0);
  // One entry per question: chosen option index, or null while unanswered.
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    Array((quizzes[module.id] ?? quizzes.m1).length).fill(null),
  );

  // Each module has its own quiz set (5 questions with explanations).
  const quiz = quizzes[module.id] ?? quizzes.m1;
  const question = quiz[qIndex];
  const isLast = qIndex === quiz.length - 1;
  const selected = answers[qIndex];
  const revealed = selected !== null;
  const { score, pct, passed } = gradeQuiz(quiz, answers);

  const handleSelect = (idx: number) => {
    if (revealed) return;
    const next = [...answers];
    next[qIndex] = idx;
    setAnswers(next);
    if (idx === question.correctIndex) {
      play("correct");
    } else {
      play("incorrect");
    }
  };

  const handleNext = async () => {
    if (isLast) {
      // Persist the attempt (pass or fail) — non-critical if storage is down.
      try {
        await recordQuizAttempt({ moduleId: module.id, answers, score, pct, passed });
      } catch {
        /* best effort — grading and UX are unaffected */
      }
      // Completion is granted exactly once, and only on a passing score.
      if (passed) {
        await reward(250, `Completed quiz: ${module.title}`, {
          source: "quiz",
          refId: module.id,
        });
        onComplete();
        play("achievement");
      } else {
        play("success");
      }
      setPhase("done");
    } else {
      setQIndex((i) => i + 1);
      play("click");
    }
  };

  const handleRetake = () => {
    setPhase("quiz");
    setQIndex(0);
    setAnswers(Array(quiz.length).fill(null));
  };

  /* ---------------------------- Reading phase ---------------------------- */
  if (phase === "reading") {
    return (
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() => {
            play("click");
            onExit();
          }}
          className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to modules
        </button>

        <article className="mt-6 overflow-hidden rounded-2xl border border-border bg-card">
          {/* Header */}
          <div className="border-b border-border bg-[#0c100e] px-6 py-6 sm:px-8">
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                {module.level}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3.5" />
                {module.durationMin} min
              </span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <BookOpen className="size-3.5" />
                {module.lessons} lessons in curriculum · preview
              </span>
            </div>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {module.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {module.description}
            </p>
          </div>

          {/* Body */}
          <div className="px-6 py-7 sm:px-8">
            <div className="prose-investiq space-y-5 text-[15px] leading-relaxed text-foreground/85">
              <p>
                Welcome to <strong className="text-foreground">{module.title}</strong>.
                In this lesson we&apos;ll cover the essentials — then check your
                understanding with a short quiz.
              </p>

              <h2 className="pt-2 text-base font-semibold text-foreground">
                Key topics
              </h2>
              <ul className="space-y-2.5">
                {module.topics.map((topic, i) => (
                  <li key={topic} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 font-mono text-[11px] font-semibold text-primary">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{topic}</span>
                  </li>
                ))}
              </ul>

              <div className="rounded-xl border border-primary/25 bg-primary/6 p-5">
                <h3 className="text-sm font-semibold text-primary">
                  Core idea
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-foreground/85">
                  {module.coreIdea}
                </p>
              </div>

              <p className="text-sm text-muted-foreground">
                <em>
                  Preview lesson — sample curriculum. Full lesson-by-lesson
                  writing for all {module.lessons} lessons ships with the
                  complete academy release.
                </em>
              </p>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-between">
              <Button variant="outline" onClick={onExit}>
                Save &amp; exit
              </Button>
              <Button
                onClick={() => {
                  setPhase("quiz");
                  play("click");
                }}
                className="group gap-2"
              >
                Take the quiz
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Button>
            </div>
          </div>
        </article>
      </div>
    );
  }

  /* ------------------------------ Quiz phase ------------------------------ */
  if (phase === "quiz") {
    return (
      <div className="mx-auto max-w-2xl">
        <button
          type="button"
          onClick={() => {
            play("click");
            setPhase("reading");
          }}
          className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to lesson
        </button>

        <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-card">
          {/* Progress header */}
          <div className="border-b border-border bg-[#0c100e] px-6 py-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-foreground">
                Quiz · {module.title}
              </p>
              <p className="font-mono text-xs text-muted-foreground tnum">
                {qIndex + 1} / {quiz.length}
              </p>
            </div>
            <div className="mt-3 flex gap-1.5">
              {quiz.map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors",
                    i < qIndex
                      ? "bg-primary"
                      : i === qIndex
                        ? "bg-primary/50"
                        : "bg-muted",
                  )}
                />
              ))}
            </div>
          </div>

          {/* Question */}
          <div className="px-6 py-7 sm:px-8">
            <p className="text-[15px] font-medium leading-snug text-foreground sm:text-base">
              {question.question}
            </p>

            <div className="mt-6 space-y-3">
              {question.options.map((option, idx) => {
                const isCorrect = idx === question.correctIndex;
                const isSelected = selected === idx;
                let style =
                  "border-border bg-background hover:border-primary/40 hover:bg-accent/50";
                if (revealed && isCorrect)
                  style = "border-positive/60 bg-positive/10";
                else if (revealed && isSelected && !isCorrect)
                  style = "border-negative/60 bg-negative/10";
                else if (revealed) style = "border-border bg-background opacity-55";

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelect(idx)}
                    disabled={revealed}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-sm transition-all duration-200",
                      style,
                      !revealed &&
                        "cursor-pointer focus-visible:outline-2 focus-visible:outline-ring",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-medium",
                        revealed && isCorrect
                          ? "border-positive bg-positive text-background"
                          : revealed && isSelected
                            ? "border-negative bg-negative text-background"
                            : "border-border text-muted-foreground",
                      )}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="flex-1 text-foreground/90">{option}</span>
                    {revealed && isCorrect && (
                      <CheckCircle2 className="size-4 shrink-0 text-positive" />
                    )}
                    {revealed && isSelected && !isCorrect && (
                      <XCircle className="size-4 shrink-0 text-negative" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Explanation */}
            {revealed && (
              <div
                className={cn(
                  "mt-5 rounded-xl border px-4 py-3.5",
                  selected === question.correctIndex
                    ? "border-positive/40 bg-positive/8"
                    : "border-negative/40 bg-negative/8",
                )}
              >
                <p className="text-sm font-medium text-foreground">
                  {selected === question.correctIndex
                    ? "Correct!"
                    : "Not quite — here's why:"}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {question.explanation}
                </p>
              </div>
            )}

            <div className="mt-7 flex justify-between">
              <span className="font-mono text-xs text-muted-foreground tnum">
                Score: {score} / {quiz.length}
              </span>
              <Button
                onClick={handleNext}
                disabled={!revealed}
                className="group gap-2"
              >
                {isLast ? "Finish quiz" : "Next question"}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------- Completion phase --------------------------- */
  return (
    <div className="mx-auto max-w-md">
      <div className="overflow-hidden rounded-2xl border border-border bg-card text-center">
        <div
          className={cn(
            "px-6 py-10",
            passed ? "bg-primary/6" : "bg-warning/6",
          )}
        >
          <span
            className={cn(
              "mx-auto flex size-16 items-center justify-center rounded-2xl",
              passed ? "bg-primary/15 text-primary" : "bg-warning/15 text-warning",
            )}
          >
            <Trophy className="size-8" />
          </span>

          <h1 className="mt-5 text-xl font-semibold text-foreground">
            {passed ? "Lesson complete!" : "Good effort — try again?"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You scored {score} of {quiz.length} ({pct}%)
            {passed
              ? " — a ₹250 virtual reward was credited to your cash."
              : ` — the pass mark is ${QUIZ_PASS_PCT}%.`}
          </p>

          {/* Score ring */}
          <div className="mx-auto mt-6 flex size-28 items-center justify-center rounded-full border-4 border-primary/30">
            <span className="font-mono text-3xl font-bold text-primary tnum">
              {pct}%
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3 p-6">
          <Button
            onClick={() => {
              play("click");
              onExit();
            }}
          >
            Back to academy
          </Button>
          <Button variant="outline" onClick={() => {
            play("click");
            handleRetake();
          }}>
            Retake quiz
          </Button>
        </div>
      </div>
    </div>
  );
}
