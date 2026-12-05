"use client";

import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/sfx";

/** Final call-to-action band before the footer. */
export function CTA() {
  const reduce = useReducedMotion();

  return (
    <section className="relative py-24 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.8, ease: [0.21, 0.6, 0.35, 1] }}
          className="noise-overlay relative overflow-hidden rounded-3xl border border-primary/25 bg-[#0c100e] px-6 py-16 text-center sm:px-12 sm:py-20"
        >
          {/* Background effects */}
          <div
            className="pointer-events-none absolute inset-0 -z-0"
            style={{
              background:
                "radial-gradient(ellipse 60% 80% at 50% 120%, rgba(16,223,142,0.18), transparent 65%), radial-gradient(ellipse 40% 50% at 80% -10%, rgba(79,209,197,0.1), transparent 60%)",
            }}
            aria-hidden="true"
          />
          <div className="bg-grid absolute inset-0 -z-0 opacity-70" aria-hidden="true" />

          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-medium text-primary">
              <Sparkles className="size-3.5" />
              Free to start · Virtual money only
            </span>

            <h2 className="mx-auto mt-6 max-w-2xl text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              Your first ₹1,00,000 is
              <span className="text-gradient-emerald"> on us</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
              Create a free account, complete your first lesson, and make your
              first simulated trade in under five minutes.
            </p>

            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                size="lg"
                asChild
                className="group h-12 gap-2 px-8 text-sm font-semibold shadow-[0_0_48px_-12px_rgba(16,223,142,0.65)]"
              >
                <Link href="/sign-up" onClick={() => playSound("click")}>
                  Create free account
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                asChild
                className="h-12 px-8 text-sm"
              >
                <Link href="/simulator" onClick={() => playSound("click")}>
                  Try the simulator first
                </Link>
              </Button>
            </div>

            <p className="mt-6 text-xs text-muted-foreground">
              No credit card required · No real money involved · Cancel anytime
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
