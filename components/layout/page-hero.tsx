import type { ReactNode } from "react";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { Reveal } from "@/components/motion/reveal";

interface PageHeroProps {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: ReactNode;
}

/** Shared wrapper for public content pages (about, legal, pricing…). */
export function PublicPage({
  eyebrow,
  title,
  description,
  children,
}: PageHeroProps) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <section className="relative overflow-hidden pb-20 pt-32 sm:pb-24 sm:pt-36">
          {/* Background */}
          <div className="pointer-events-none absolute inset-0 -z-10">
            <div className="bg-grid absolute inset-0" />
            <div
              className="absolute -top-32 left-1/2 h-80 w-[700px] -translate-x-1/2 rounded-full opacity-50 blur-[110px]"
              style={{
                background:
                  "radial-gradient(ellipse at center, rgba(16,223,142,0.14), transparent 70%)",
              }}
              aria-hidden="true"
            />
          </div>

          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <Reveal>
              {eyebrow && (
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                  {eyebrow}
                </p>
              )}
              <h1 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                {title}
              </h1>
              {description && (
                <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
                  {description}
                </p>
              )}
            </Reveal>
          </div>
        </section>

        <div className="mx-auto max-w-4xl px-4 pb-24 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

interface LegalSection {
  heading: string;
  body: ReactNode;
}

/** Renders structured legal content as readable sections. */
export function LegalContent({
  sections,
  updated,
}: {
  sections: LegalSection[];
  updated: string;
}) {
  return (
    <div>
      <p className="mb-8 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
        Last updated: <span className="text-foreground/90">{updated}</span>
        {" · "}
        <span className="text-warning">
          Draft for review — highlighted placeholders await business details
          you confirm before launch.
        </span>
      </p>

      <div className="space-y-10">
        {sections.map((s, i) => (
          <Reveal key={s.heading} delay={Math.min(i * 0.03, 0.2)}>
            <section>
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                <span className="mr-3 font-mono text-sm font-medium text-primary tnum">
                  {String(i + 1).padStart(2, "0")}
                </span>
                {s.heading}
              </h2>
              <div className="mt-3.5 space-y-3.5 pl-0 text-sm leading-relaxed text-muted-foreground sm:pl-9">
                {s.body}
              </div>
            </section>
          </Reveal>
        ))}
      </div>
    </div>
  );
}

/** Inline marker for details the client must confirm. */
export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <span className="rounded bg-warning/12 px-1.5 py-0.5 text-[13px] font-medium text-warning decoration-wavy decoration-warning/50 underline-offset-2">
      {children}
    </span>
  );
}
