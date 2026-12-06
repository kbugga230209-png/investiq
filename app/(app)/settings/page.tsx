"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import {
  Volume2,
  VolumeX,
  Bell,
  Eye,
  RotateCcw,
  User,
  Shield,
  Info,
  Download,
  Upload,
  ShieldCheck,
} from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { useSound } from "@/components/providers/sound-provider";
import { usePortfolio } from "@/components/providers/portfolio-provider";
import { useEntitlement } from "@/components/providers/entitlement-provider";
import Link from "next/link";
import { playSound } from "@/lib/sfx";
import {
  exportAll,
  getSetting,
  importAll,
  reconcileDb,
  setSetting,
} from "@/lib/persistence";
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
        "flex items-start justify-between gap-4 px-5 py-5",
        disabled && "opacity-85",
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


export default function SettingsPage() {
  const { account, logout } = useEntitlement();
  const { enabled: soundOn, setEnabled: setSound } = useSound();
  const { reset } = usePortfolio();
  const [notifications, setNotifications] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmImport, setConfirmImport] = useState(false);
  const [dataStatus, setDataStatus] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const reducedMotion = useReducedMotion();

  // Notifications preference is stored in the local database (IndexedDB).
  useEffect(() => {
    getSetting<boolean>("notifications")
      .then((v) => {
        if (typeof v === "boolean") setNotifications(v);
      })
      .catch(() => {});
  }, []);

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    void reset();
    setConfirmReset(false);
    playSound("success");
  };

  /* ------------------------------ Your data ----------------------------- */
  const handleExport = async () => {
    try {
      const { payload, byteSize } = await exportAll();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `investiq-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setDataStatus(`Exported a ${(byteSize / 1024).toFixed(1)} KB backup.`);
    } catch {
      setDataStatus("Export failed — database unavailable.");
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const result = await importAll(JSON.parse(text) as unknown);
      if (result.ok) {
        const rows = Object.values(result.restored).reduce((a, b) => a + b, 0);
        setDataStatus(`Restored ${rows} rows. Reloading…`);
        setTimeout(() => window.location.reload(), 700);
      } else {
        setDataStatus(result.error);
      }
    } catch {
      setDataStatus("Could not read that file as JSON.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
      setConfirmImport(false);
    }
  };

  const handleVerify = async () => {
    try {
      const { ok, issues } = await reconcileDb();
      setDataStatus(
        ok
          ? "Verified: cash and holdings match a full replay of the ledger."
          : `Mismatch detected: ${issues.map((i) => i.field).join(", ")}`,
      );
    } catch {
      setDataStatus("Verify failed — database unavailable.");
    }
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
              onChange={(v) => {
                setNotifications(v);
                void setSetting("notifications", v).catch(() => {});
              }}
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
                    {account ? "Signed in" : "Account"}
                  </p>
                  {account ? (
                    <>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        <span className="text-foreground" data-testid="account-email">
                          {account.email}
                        </span>
                        {account.emailVerified ? " · verified" : " · unverified"} —
                        your Plus subscription follows this account on every
                        device. Signing out never touches local data in this
                        browser.
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                      You&apos;re using InvestIQ without an account. Sign in to
                      keep Plus and purchases attached to your email across
                      the website and the Android app. Local portfolios never
                      leave this browser either way.
                    </p>
                  )}
                </div>
              </div>
              {account ? (
                <button
                  type="button"
                  data-testid="sign-out"
                  onClick={() => void logout()}
                  className="mt-1 shrink-0 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                >
                  Sign out
                </button>
              ) : (
                <Link
                  href="/sign-in"
                  data-testid="sign-in-link"
                  className="mt-1 shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Sign in
                </Link>
              )}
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
                      className="text-primary underline underline-offset-4"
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
                    Restores the original sample portfolio (built from a
                    ₹1,00,000 virtual deposit). Your simulated trades will be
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

      {/* Your data */}
      <Reveal delay={0.19} className="mt-6">
        <section
          aria-label="Your data"
          className="overflow-hidden rounded-2xl border border-border bg-card"
        >
          <h2 className="border-b border-border px-5 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Your data
          </h2>
          <div className="space-y-5 px-5 py-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Download className="size-4.5" strokeWidth={1.8} />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Export backup
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                    Download a JSON file with your portfolio, ledger, academy
                    progress, journal and settings. Stored only on this device.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleExport()}
                className="shrink-0 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-all hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                Export JSON
              </button>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Upload className="size-4.5" strokeWidth={1.8} />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Restore from backup
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                    Replaces current local data with a previously exported
                    backup file. Invalid files are rejected without changing
                    anything.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!confirmImport) {
                    setConfirmImport(true);
                    setTimeout(() => setConfirmImport(false), 3500);
                    return;
                  }
                  fileRef.current?.click();
                }}
                className={cn(
                  "shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-all focus-visible:outline-2 focus-visible:outline-ring",
                  confirmImport
                    ? "bg-warning text-background"
                    : "border border-border text-foreground hover:bg-accent",
                )}
              >
                {confirmImport ? "Click again to choose file" : "Import backup"}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportFile(f);
                }}
              />
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ShieldCheck className="size-4.5" strokeWidth={1.8} />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Verify integrity
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                    Replays your full transaction ledger and checks that cash
                    and holdings still match it exactly.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleVerify()}
                className="shrink-0 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-all hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                Verify
              </button>
            </div>

            <p
              role="status"
              aria-live="polite"
              className="min-h-4 text-xs leading-relaxed text-muted-foreground"
            >
              {dataStatus}
            </p>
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
