"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Volume2,
  VolumeX,
  Bell,
  Eye,
  RotateCcw,
  User,
  Shield,
  Info,
} from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { useSound } from "@/components/providers/sound-provider";
import { usePortfolio } from "@/components/providers/portfolio-provider";
import { playSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

function ToggleRow({
  icon: Icon,
  title,
  description,
  checked,
  onChange,
  disabled = false,
  badge,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  badge?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 px-5 py-4.5 py-5",
        disabled && "opacity-60",
      )}
    >
      <div className="flex gap-3.5">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4.5" strokeWidth={1.8} />
        </span>
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            {title}
            {badge && (
              <span className="rounded-full border border-border px-2 py-px text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {badge}
              </span>
            )}
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          onChange(!checked);
          if (!checked) playSound("click");
        }}
        className={cn(
          "relative mt-1 h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed",
          checked ? "bg-primary" : "bg-muted",
        )}
      >
        <span
          className={cn(
            "absolute top-1 size-4 rounded-full bg-foreground transition-transform",
            checked ? "translate-x-6" : "translate-x-1",
          )}
        />
      </button>
    </div>
  );
}

/* System reduced-motion preference as an external store. */
function subscribeReducedMotion(cb: () => void): () => void {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function getReducedMotionSnapshot(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export default function SettingsPage() {
  const { enabled: soundOn, setEnabled: setSound } = useSound();
  const { reset } = usePortfolio();
  const [notifications, setNotifications] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    reset();
    setConfirmReset(false);
    playSound("success");
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <Reveal>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Control sound, motion and demo data. Preferences are saved in this
          browser.
        </p>
      </Reveal>

      {/* Preferences */}
      <Reveal delay={0.08} className="mt-7">
        <section
          aria-label="Preferences"
          className="overflow-hidden rounded-2xl border border-border bg-card"
        >
          <h2 className="border-b border-border px-5 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Experience
          </h2>
          <div className="divide-y divide-border/70">
            <ToggleRow
              icon={soundOn ? Volume2 : VolumeX}
              title="Interface sounds"
              description="Subtle audio feedback for quiz answers, trades and achievements. Off by default — sounds never play without your permission."
              checked={soundOn}
              onChange={setSound}
            />
            <ToggleRow
              icon={Eye}
              title="Reduced motion (system)"
              description="Your operating system currently requests reduced motion — animations across InvestIQ are automatically minimised. This follows your system setting."
              checked={reducedMotion}
              onChange={() => {}}
              disabled
              badge="System"
            />
            <ToggleRow
              icon={Bell}
              title="Notifications"
              description="Browser notifications for challenge deadlines and lesson reminders. Not yet available — planned for a future release."
              checked={notifications}
              onChange={setNotifications}
              disabled
              badge="Planned"
            />
          </div>
        </section>
      </Reveal>

      {/* Account */}
      <Reveal delay={0.12} className="mt-6">
        <section
          aria-label="Account"
          className="overflow-hidden rounded-2xl border border-border bg-card"
        >
          <h2 className="border-b border-border px-5 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Account
          </h2>
          <div className="divide-y divide-border/70">
            <div className="flex items-start justify-between gap-4 px-5 py-5">
              <div className="flex gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <User className="size-4.5" strokeWidth={1.8} />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Profile
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                    Sign-in, profile details and email preferences become
                    available once authentication is connected (Supabase).
                    Until then you are using InvestIQ as a local demo.
                  </p>
                </div>
              </div>
              <span className="mt-1 shrink-0 rounded-full border border-border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Planned
              </span>
            </div>

            <div className="flex items-start justify-between gap-4 px-5 py-5">
              <div className="flex gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Shield className="size-4.5" strokeWidth={1.8} />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Privacy controls
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                    Your demo data never leaves this browser. See our{" "}
                    <a
                      href="/privacy"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      Privacy Policy
                    </a>{" "}
                    for the full picture.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </Reveal>

      {/* Demo data */}
      <Reveal delay={0.16} className="mt-6">
        <section
          aria-label="Demo data"
          className="overflow-hidden rounded-2xl border border-border bg-card"
        >
          <h2 className="border-b border-border px-5 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Demo data
          </h2>
          <div className="px-5 py-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
                  <RotateCcw className="size-4.5" strokeWidth={1.8} />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Reset virtual portfolio
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                    Restores the starting balance of ₹1,00,000 virtual currency
                    and the sample holdings. Your simulated trades will be
                    deleted.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className={cn(
                  "shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-all focus-visible:outline-2 focus-visible:outline-ring",
                  confirmReset
                    ? "bg-negative text-background"
                    : "border border-border text-foreground hover:bg-accent",
                )}
              >
                {confirmReset ? "Click again to confirm" : "Reset portfolio"}
              </button>
            </div>
          </div>
        </section>
      </Reveal>

      {/* Info note */}
      <Reveal delay={0.2} className="mt-6">
        <div className="flex gap-3.5 rounded-xl border border-border bg-[#0c100e] p-5">
          <Info className="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            This environment is a functional demo: sound, portfolio state and
            journal entries genuinely work and persist locally. Account
            sync, cloud save and cross-device progress arrive with the
            Supabase integration.
          </p>
        </div>
      </Reveal>
    </div>
  );
}
