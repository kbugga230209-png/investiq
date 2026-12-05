/**
 * Unit tests for academy/quiz logic (Task 4/7): grading, pass threshold,
 * unlock rules and progress calculations.
 */
import { describe, expect, it } from "vitest";
import {
  QUIZ_PASS_PCT,
  canOpenModule,
  completedLessons,
  gradeQuiz,
  overallModuleProgress,
  totalLessons,
} from "@/lib/academy";
import { modules, quizzes, sampleQuiz, type LessonModule } from "@/lib/sample-data";

describe("gradeQuiz", () => {
  it("scores a fully correct attempt as passed", () => {
    const answers = sampleQuiz.map((q) => q.correctIndex);
    const g = gradeQuiz(sampleQuiz, answers);
    expect(g.score).toBe(5);
    expect(g.pct).toBe(100);
    expect(g.passed).toBe(true);
  });

  it("applies the 60% pass mark (3/5 pass, 2/5 fail)", () => {
    const threeRight = [sampleQuiz[0].correctIndex, sampleQuiz[1].correctIndex, sampleQuiz[2].correctIndex, 3, 3];
    const g3 = gradeQuiz(sampleQuiz, threeRight);
    expect(g3.pct).toBe(60);
    expect(g3.passed).toBe(true);

    const twoRight = [sampleQuiz[0].correctIndex, sampleQuiz[1].correctIndex, 3, 3, 3];
    const g2 = gradeQuiz(sampleQuiz, twoRight);
    expect(g2.pct).toBe(40);
    expect(g2.passed).toBe(false);
    expect(QUIZ_PASS_PCT).toBe(60);
  });

  it("treats unanswered questions as wrong (no free points)", () => {
    const g = gradeQuiz(sampleQuiz, [sampleQuiz[0].correctIndex, null, null, null, null]);
    expect(g.score).toBe(1);
    expect(g.pct).toBe(20);
    expect(g.passed).toBe(false);
  });

  it("never awards a point for a wrong selection", () => {
    const wrong = sampleQuiz.map((q) => (q.correctIndex + 1) % q.options.length);
    const g = gradeQuiz(sampleQuiz, wrong);
    expect(g.score).toBe(0);
    expect(g.passed).toBe(false);
  });
});

describe("per-module quizzes (Task 4 completeness)", () => {
  it("every module has its own 5-question quiz with explanations", () => {
    for (const m of modules) {
      const quiz = quizzes[m.id];
      expect(quiz, `quiz for ${m.id}`).toBeDefined();
      expect(quiz.length, `${m.id} length`).toBe(5);
      for (const q of quiz) {
        expect(q.options.length, `${q.id} options`).toBe(4);
        expect(q.correctIndex, `${q.id} correctIndex in range`).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex, `${q.id} correctIndex in range`).toBeLessThan(4);
        expect(q.explanation?.length ?? 0, `${q.id} explanation`).toBeGreaterThan(20);
      }
    }
  });

  it("quiz sets are distinct across modules (not one shared set)", () => {
    const firsts = modules.map((m) => quizzes[m.id][0].question);
    expect(new Set(firsts).size).toBe(modules.length);
  });
});

describe("progress calculations", () => {
  it("counts 43 curriculum lessons across the six modules", () => {
    expect(totalLessons(modules)).toBe(43);
  });

  it("derives completed lessons from module progress (no hand-typed totals)", () => {
    // m1: 6 × 100% = 6 · m2: 8 × 62% = 4.96 → Σ 10.96 → 11
    expect(completedLessons(modules)).toBe(11);
    expect(completedLessons(modules)).toBeLessThan(totalLessons(modules));
  });

  it("overall progress is the mean of module progress", () => {
    // (100 + 62 + 0 + 0 + 0 + 0) / 6 = 27
    expect(overallModuleProgress(modules)).toBe(27);
    expect(overallModuleProgress([])).toBe(0);
  });

  it("completedLessons never exceeds totalLessons on any subset", () => {
    const custom: LessonModule[] = [
      { ...modules[0], progressPct: 100 },
      { ...modules[1], progressPct: 50 },
    ];
    expect(completedLessons(custom)).toBeLessThanOrEqual(totalLessons(custom));
  });
});

describe("unlock rules", () => {
  it("preview modules (m1–m3) open; locked modules (m4–m6) do not", () => {
    const byId = Object.fromEntries(modules.map((m) => [m.id, m]));
    expect(canOpenModule(byId.m1)).toBe(true);
    expect(canOpenModule(byId.m2)).toBe(true);
    expect(canOpenModule(byId.m3)).toBe(true);
    expect(canOpenModule(byId.m4)).toBe(false);
    expect(canOpenModule(byId.m5)).toBe(false);
    expect(canOpenModule(byId.m6)).toBe(false);
  });
});
