"use client";

import { useEffect, useState } from "react";
import {
  Plus,
  CalendarDays,
  Brain,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { Reveal, Stagger } from "@/components/motion/reveal";
import { useSound } from "@/components/providers/sound-provider";
import { journalEntries, type JournalEntry } from "@/lib/sample-data";
import { addJournalEntry, getJournalEntries } from "@/lib/persistence";
import { cn } from "@/lib/utils";

const emotionStyles: Record<JournalEntry["emotion"], string> = {
  Confident: "border-positive/40 bg-positive/10 text-positive",
  Anxious: "border-warning/40 bg-warning/10 text-warning",
  Neutral: "border-border bg-muted text-muted-foreground",
  Greedy: "border-chart-4/40 bg-chart-4/10 text-chart-4",
  Fearful: "border-negative/40 bg-negative/10 text-negative",
};

export default function JournalPage() {
  const { play } = useSound();
  const [entries, setEntries] = useState(journalEntries);

  // Hydrate user-written entries from IndexedDB (user rows sit above seeds).
  useEffect(() => {
    let cancelled = false;
    getJournalEntries()
      .then((rows) => {
        if (cancelled || rows.length === 0) return;
        setEntries((prev) => {
          const existing = new Set(prev.map((e) => e.id));
          const incoming = rows
            .filter((r) => !existing.has(r.id))
            .map<JournalEntry>((r) => ({
              id: r.id,
              date: r.date,
              symbol: r.symbol,
              title: r.title,
              thesis: r.thesis,
              emotion: (r.emotion as JournalEntry["emotion"]) ?? "Neutral",
              ...(r.tags ? { tags: r.tags } : {}),
            }));
          return incoming.length > 0 ? [...incoming, ...prev] : prev;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const [composing, setComposing] = useState(false);
  const [draftSymbol, setDraftSymbol] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftThesis, setDraftThesis] = useState("");
  const [draftEmotion, setDraftEmotion] =
    useState<JournalEntry["emotion"]>("Neutral");

  const handleSubmit = () => {
    if (!draftTitle.trim() || !draftThesis.trim()) return;
    const entry: JournalEntry = {
      id: `j-${Date.now()}`,
      date: new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
      symbol: draftSymbol.trim().toUpperCase() || "GENERAL",
      title: draftTitle.trim(),
      thesis: draftThesis.trim(),
      emotion: draftEmotion,
    };
    setEntries((prev) => [entry, ...prev]);
    void addJournalEntry({
      id: entry.id,
      date: entry.date,
      symbol: entry.symbol,
      title: entry.title,
      thesis: entry.thesis,
      emotion: entry.emotion,
    }).catch(() => {});
    setDraftSymbol("");
    setDraftTitle("");
    setDraftThesis("");
    setDraftEmotion("Neutral");
    setComposing(false);
    play("success");
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Investment journal
              <span className="rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-warning">
                Sample data
              </span>
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Write the thesis behind every decision — then review what
              actually happened.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              play("click");
              setComposing((v) => !v);
            }}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors",
              composing
                ? "border border-border text-foreground hover:bg-accent"
                : "bg-primary text-primary-foreground hover:bg-primary/85",
            )}
          >
            {composing ? (
              "Cancel"
            ) : (
              <>
                <Plus className="size-4" />
                New entry
              </>
            )}
          </button>
        </div>
      </Reveal>

      {/* Composer */}
      {composing && (
        <Reveal className="mt-6">
          <div className="rounded-2xl border border-primary/30 bg-card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkles className="size-4 text-primary" />
              New journal entry
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="j-symbol"
                  className="block text-xs font-medium text-muted-foreground"
                >
                  Stock symbol (optional)
                </label>
                <input
                  id="j-symbol"
                  value={draftSymbol}
                  onChange={(e) => setDraftSymbol(e.target.value)}
                  placeholder="e.g. RELIANCE"
                  className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-2.5 font-mono text-sm text-foreground outline-none transition-colors focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div>
                <label
                  htmlFor="j-emotion"
                  className="block text-xs font-medium text-muted-foreground"
                >
                  Mindset
                </label>
                <select
                  id="j-emotion"
                  value={draftEmotion}
                  onChange={(e) =>
                    setDraftEmotion(e.target.value as JournalEntry["emotion"])
                  }
                  className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
                >
                  {(
                    [
                      "Confident",
                      "Neutral",
                      "Anxious",
                      "Greedy",
                      "Fearful",
                    ] as const
                  ).map((em) => (
                    <option key={em} value={em}>
                      {em}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="j-title"
                className="block text-xs font-medium text-muted-foreground"
              >
                Title
              </label>
              <input
                id="j-title"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="What's the decision about?"
                className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="mt-4">
              <label
                htmlFor="j-thesis"
                className="block text-xs font-medium text-muted-foreground"
              >
                Thesis / reasoning
              </label>
              <textarea
                id="j-thesis"
                value={draftThesis}
                onChange={(e) => setDraftThesis(e.target.value)}
                rows={4}
                placeholder="Why are you making this decision? What would change your mind?"
                className="mt-1.5 w-full resize-y rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm leading-relaxed text-foreground outline-none transition-colors focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setComposing(false)}
                className="h-9 rounded-lg border border-border px-4 text-sm text-foreground transition-colors hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!draftTitle.trim() || !draftThesis.trim()}
                className="h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Save entry
              </button>
            </div>
          </div>
        </Reveal>
      )}

      {/* Entries */}
      <Stagger className="mt-7 space-y-5" staggerDelay={0.08}>
        {entries.map((entry) => (
          <article
            key={entry.id}
            className="group rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/25 sm:p-6"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-md bg-primary/10 px-2.5 py-1 font-mono text-xs font-semibold text-primary">
                {entry.symbol}
              </span>
              <span
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                  emotionStyles[entry.emotion],
                )}
              >
                <Brain className="size-3" />
                {entry.emotion}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="size-3.5" />
                {entry.date}
              </span>
              {entry.outcome && (
                <span className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground">
                  <CheckCircle2 className="size-3" />
                  {entry.outcome}
                </span>
              )}
            </div>

            <h2 className="mt-3.5 text-base font-semibold text-foreground">
              {entry.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {entry.thesis}
            </p>
          </article>
        ))}
      </Stagger>

      <Reveal delay={0.15}>
        <div className="mt-8 rounded-xl border border-border bg-[#0c100e] p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Why journaling: </span>
            Investors who write down their reasoning make fewer emotional
            trades and learn faster from mistakes. Entries in this demo are
            stored in your browser only.
          </p>
        </div>
      </Reveal>
    </div>
  );
}
