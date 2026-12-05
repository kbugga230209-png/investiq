/**
 * Pure academy/quiz logic — single source of truth for grading, pass
 * thresholds and progress calculations (unit-tested in `lib/academy.test.ts`).
 */
import type { LessonModule, QuizQuestion } from "@/lib/sample-data";

/** Passing score for a module quiz (percent). */
export const QUIZ_PASS_PCT = 60;

export interface QuizGrade {
  score: number;
  total: number;
  pct: number;
  passed: boolean;
}

/**
 * Grade a quiz against selected answers (index per question; unanswered
 * questions count as wrong). `answers[i]` is the chosen option index.
 */
export function gradeQuiz(quiz: QuizQuestion[], answers: (number | null)[]): QuizGrade {
  const total = quiz.length;
  let score = 0;
  for (let i = 0; i < total; i++) {
    const given = answers[i];
    if (given !== null && given !== undefined && given === quiz[i].correctIndex) {
      score += 1;
    }
  }
  const pct = total > 0 ? Math.round((score / total) * 100) : 0;
  return { score, total, pct, passed: pct >= QUIZ_PASS_PCT };
}

/** Total curriculum lessons across modules (sample curriculum: 43). */
export function totalLessons(modules: LessonModule[]): number {
  return modules.reduce((sum, m) => sum + m.lessons, 0);
}

/**
 * Completed lessons derived from per-module progress — never hand-typed.
 * (Σ lessons × progress%) rounded once, so partial progress is reflected
 * without double-rounding drift.
 */
export function completedLessons(modules: LessonModule[]): number {
  const raw = modules.reduce((sum, m) => sum + (m.lessons * m.progressPct) / 100, 0);
  return Math.round(raw);
}

/** Overall academy progress — mean of module progress,0–100. */
export function overallModuleProgress(modules: LessonModule[]): number {
  if (modules.length === 0) return 0;
  return Math.round(
    modules.reduce((sum, m) => sum + m.progressPct, 0) / modules.length,
  );
}

/** Unlock rule: preview tier (m1–m3) opens; the rest stay locked until shipped. */
export function canOpenModule(module: LessonModule): boolean {
  return module.status !== "locked";
}
