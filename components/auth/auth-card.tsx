"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, Info, Mail, Lock, User, KeyRound } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { useSound } from "@/components/providers/sound-provider";
import { useEntitlement } from "@/components/providers/entitlement-provider";

interface FieldErrors {
  [key: string]: string | undefined;
}

interface AuthCardProps {
  mode: "sign-in" | "sign-up";
}

type Step = "signin" | "signup" | "verify" | "reset-request" | "reset-confirm";

function validate(step: Step, data: FormData): FieldErrors {
  const errors: FieldErrors = {};
  const email = String(data.get("email") ?? "").trim();
  const password = String(data.get("password") ?? "");

  if (step === "signup" || step === "signin" || step === "reset-request") {
    if (!email) errors.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      errors.email = "Enter a valid email address.";
  }

  if (step === "signup" || step === "signin" || step === "reset-confirm") {
    if (!password) errors.password = "Password is required.";
    else if (password.length < 8)
      errors.password = "Password must be at least 8 characters.";
  }

  if (step === "signup") {
    const name = String(data.get("name") ?? "").trim();
    if (!name) errors.name = "Name is required.";
    else if (name.length < 2) errors.name = "Name is too short.";
  }

  if (step === "verify" || step === "reset-confirm") {
    const token = String(data.get("token") ?? "").trim();
    if (!token) errors.token = "Token is required.";
  }

  return errors;
}

async function postJson(path: string, body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, json };
}

/**
 * Auth form (P2.5) — real registration / verification / login / logout /
 * password-reset flows against `/api/auth/*`.
 *
 * Backend honesty: without a Supabase project the server runs its local
 * auth backend (`devMode`), which stores accounts server-side but cannot
 * send email — verification/reset tokens are shown in the UI and labelled
 * as such. Connecting NEXT_PUBLIC_SUPABASE_* switches the same UI to real
 * Supabase Auth emails with no further code changes.
 */
export function AuthCard({ mode }: AuthCardProps) {
  const { play } = useSound();
  const router = useRouter();
  const { refreshSession, refresh, authBackend } = useEntitlement();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);
  const [step, setStep] = useState<Step>(mode === "sign-up" ? "signup" : "signin");
  const [busy, setBusy] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNotices([]);
    const form = e.currentTarget;
    const data = new FormData(form);
    const validation = validate(step, data);
    setErrors(validation);
    setSubmitted(true);
    if (Object.keys(validation).length > 0) {
      play("incorrect");
      return;
    }

    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const password = String(data.get("password") ?? "");
    const name = String(data.get("name") ?? "").trim();
    const token = String(data.get("token") ?? "").trim();
    setBusy(true);
    try {
      if (step === "signup") {
        const { json } = await postJson("/api/auth/signup", { email, password, name });
        if (json.error) {
          play("incorrect");
          setNotices([String(json.error)]);
          return;
        }
        play("notify");
        if (json.verificationToken) {
          setDevToken(String(json.verificationToken));
          setNotices([String(json.notice ?? "Dev mode: verify with the token below.")]);
          setStep("verify");
        } else {
          setNotices(["Account created — check your email for the verification link."]);
        }
        return;
      }

      if (step === "verify") {
        const { json } = await postJson("/api/auth/verify", { token });
        if (json.error) {
          play("incorrect");
          setNotices([String(json.error)]);
          return;
        }
        play("success");
        setDevToken(null);
        setNotices(["Email verified — sign in to continue."]);
        setStep("signin");
        return;
      }

      if (step === "signin") {
        const { json } = await postJson("/api/auth/login", { email, password });
        if (json.error) {
          play("incorrect");
          setNotices([String(json.error)]);
          return;
        }
        play("success");
        setNotices([`Signed in as ${String((json.account as { email?: string })?.email ?? email)}.`]);
        await refreshSession();
        await refresh();
        router.push("/dashboard");
        return;
      }

      if (step === "reset-request") {
        const { json } = await postJson("/api/auth/reset", { action: "request", email });
        if (json.error) {
          play("incorrect");
          setNotices([String(json.error)]);
          return;
        }
        play("notify");
        if (json.resetToken) {
          setDevToken(String(json.resetToken));
          setNotices([String(json.notice ?? "Dev mode: use the token below.")]);
          setStep("reset-confirm");
        } else {
          setNotices(["If an account exists for that email, a reset link has been sent."]);
        }
        return;
      }

      if (step === "reset-confirm") {
        const { json } = await postJson("/api/auth/reset", { action: "confirm", token, password });
        if (json.error) {
          play("incorrect");
          setNotices([String(json.error)]);
          return;
        }
        play("success");
        setDevToken(null);
        setNotices(["Password updated — sign in with your new password."]);
        setStep("signin");
        return;
      }
    } catch {
      play("incorrect");
      setNotices(["Network error — please try again."]);
    } finally {
      setBusy(false);
    }
  };

  const heading =
    step === "signup"
      ? "Create your account"
      : step === "verify"
        ? "Verify your email"
        : step === "reset-request"
          ? "Reset your password"
          : step === "reset-confirm"
            ? "Choose a new password"
            : "Welcome back";

  const subheading =
    step === "signup"
      ? "One account works on the website and the Android app."
      : step === "verify"
        ? "Enter the verification token to activate your account."
        : step === "reset-request"
          ? "We'll send a reset token for your email."
          : step === "reset-confirm"
            ? "Token plus your new password (min 8 characters)."
            : "Sign in to continue your learning journey.";

  const inputClass =
    "w-full rounded-lg border border-input bg-background py-2.5 pl-10 pr-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20";

  return (
    <div className="flex min-h-screen">
      {/* Left: form */}
      <div className="flex w-full flex-col justify-center px-5 py-12 sm:px-10 lg:w-[480px] lg:px-14">
        <Link href="/" className="mb-10 inline-block" aria-label="InvestIQ home">
          <Logo />
        </Link>

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{heading}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{subheading}</p>

        {/* Backend disclosure — honest, visible before submit; text follows
            the live server mode (supabase | dev | unavailable). */}
        {authBackend && (
          <div
            data-testid="auth-backend-banner"
            data-mode={authBackend}
            className="mt-6 flex gap-2.5 rounded-xl border border-warning/30 bg-warning/6 px-4 py-3.5"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-warning" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">Account mode:</span>{" "}
              {authBackend === "supabase"
                ? "sign-in uses InvestIQ accounts — verification and password-reset emails are sent automatically."
                : authBackend === "unavailable"
                  ? "accounts are unavailable in this environment until Supabase is configured — sign-in is disabled."
                  : "local development mode — accounts are stored server-side, but no email can be sent, so verification and reset tokens appear right here instead of in your inbox."}
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {step === "signup" && (
            <div>
              <label htmlFor="name" className="block text-xs font-medium text-muted-foreground">
                Full name
              </label>
              <div className="relative mt-1.5">
                <User className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  aria-invalid={!!errors.name}
                  aria-describedby={errors.name ? "name-error" : undefined}
                  className={inputClass}
                  placeholder="Your name"
                />
              </div>
              {errors.name && (
                <p id="name-error" className="mt-1.5 text-xs text-negative">
                  {errors.name}
                </p>
              )}
            </div>
          )}

          {(step === "signup" || step === "signin" || step === "reset-request") && (
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-muted-foreground">
                Email address
              </label>
              <div className="relative mt-1.5">
                <Mail className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  className={inputClass}
                  placeholder="you@example.com"
                />
              </div>
              {errors.email && (
                <p id="email-error" className="mt-1.5 text-xs text-negative">
                  {errors.email}
                </p>
              )}
            </div>
          )}

          {(step === "signup" || step === "signin" || step === "reset-confirm") && (
            <div>
              <label htmlFor="password" className="block text-xs font-medium text-muted-foreground">
                {step === "reset-confirm" ? "New password" : "Password"}
              </label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={step === "signin" ? "current-password" : "new-password"}
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  className={inputClass}
                  placeholder={step === "signin" ? "Your password" : "At least 8 characters"}
                />
              </div>
              {errors.password && (
                <p id="password-error" className="mt-1.5 text-xs text-negative">
                  {errors.password}
                </p>
              )}
            </div>
          )}

          {(step === "verify" || step === "reset-confirm") && (
            <div>
              <label htmlFor="token" className="block text-xs font-medium text-muted-foreground">
                {step === "verify" ? "Verification token" : "Reset token"}
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="token"
                  name="token"
                  type="text"
                  autoComplete="one-time-code"
                  defaultValue={devToken ?? ""}
                  aria-invalid={!!errors.token}
                  aria-describedby={errors.token ? "token-error" : undefined}
                  className={inputClass}
                  placeholder="verify_… or reset_…"
                  data-testid="auth-token-input"
                />
              </div>
              {errors.token && (
                <p id="token-error" className="mt-1.5 text-xs text-negative">
                  {errors.token}
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            data-testid="auth-submit"
            className="group flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/90 shadow-[0_0_32px_-12px_rgba(16,223,142,0.7)] disabled:opacity-60"
          >
            {busy
              ? "Working…"
              : step === "signup"
                ? "Create account"
                : step === "verify"
                  ? "Verify email"
                  : step === "reset-request"
                    ? "Send reset token"
                    : step === "reset-confirm"
                      ? "Set new password"
                      : "Sign in"}
            {!busy && <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />}
          </button>

          {step === "signin" && (
            <button
              type="button"
              data-testid="auth-forgot"
              onClick={() => {
                setStep("reset-request");
                setErrors({});
                setNotices([]);
              }}
              className="w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Forgot password?
            </button>
          )}

          {devToken && (
            <div
              role="status"
              data-testid="dev-token-notice"
              className="flex gap-2.5 rounded-lg border border-warning/40 bg-warning/8 px-4 py-3 text-xs leading-relaxed text-foreground"
            >
              <Info className="mt-0.5 size-4 shrink-0 text-warning" />
              <span>
                No email was sent (local auth mode). Token:{" "}
                <code className="font-mono font-medium text-warning" data-testid="dev-token">
                  {devToken}
                </code>
              </span>
            </div>
          )}

          {/* Notices */}
          {notices.map((n, i) => (
            <div
              key={i}
              role="status"
              data-testid={i === notices.length - 1 ? "auth-notice" : undefined}
              className="flex gap-2.5 rounded-lg border border-primary/40 bg-primary/8 px-4 py-3 text-xs leading-relaxed text-foreground"
            >
              <Info className="mt-0.5 size-4 shrink-0 text-primary" />
              {n}
            </div>
          ))}
        </form>

        <p className="mt-6 text-sm text-muted-foreground">
          {step === "signup"
            ? "Already have an account? "
            : step === "verify" || step === "reset-request" || step === "reset-confirm"
              ? "Remembered it? "
              : "New to InvestIQ? "}
          <button
            type="button"
            data-testid={
              step === "signup" ? "go-signin" : step === "signin" ? "go-signup" : "go-signin-alt"
            }
            onClick={() => {
              setStep(step === "signup" ? "signin" : "signup");
              setErrors({});
              setNotices([]);
              setDevToken(null);
            }}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {step === "signup" ? "Sign in" : "Create one free"}
          </button>
          {step !== "signup" && step !== "signin" && (
            <button
              type="button"
              onClick={() => {
                setStep("signin");
                setErrors({});
                setNotices([]);
                setDevToken(null);
              }}
              className="ml-2 font-medium text-primary underline-offset-4 hover:underline"
            >
              back to sign in
            </button>
          )}
        </p>

        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          By continuing you agree to our{" "}
          <Link href="/terms" className="underline underline-offset-4">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-4">
            Privacy Policy
          </Link>
          .
        </p>

        {submitted && Object.keys(errors).length > 0 && (
          <p className="sr-only" role="alert">
            Form contains validation errors.
          </p>
        )}
      </div>

      {/* Right: brand panel */}
      <div className="relative hidden flex-1 overflow-hidden border-l border-border lg:block">
        <div className="bg-grid absolute inset-0" aria-hidden="true" />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 60% at 60% 40%, rgba(16,223,142,0.14), transparent 65%)",
          }}
          aria-hidden="true"
        />
        <div className="relative flex h-full flex-col items-start justify-center px-14">
          <span className="rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-medium text-primary">
            Learn · Practise · Improve
          </span>
          <h2 className="mt-6 max-w-md text-3xl font-semibold leading-tight tracking-tight text-foreground">
            Understand the market.
            <br />
            <span className="text-gradient-emerald">Master your decisions.</span>
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
            Structured lessons, instant-feedback quizzes and a realistic
            virtual stock market — everything you need before risking real
            money.
          </p>

          <ul className="mt-8 space-y-3.5">
            {[
              "₹1,00,000 virtual currency to start",
              "Six progressive learning modules",
              "Simulated market with realistic price action",
              "No real money, ever",
            ].map((item) => (
              <li key={item} className="flex items-center gap-3 text-sm text-foreground/85">
                <span className="flex size-5 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary">
                  ✓
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
