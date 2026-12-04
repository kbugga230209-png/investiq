"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowRight, Info, Mail, Lock, User } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { useSound } from "@/components/providers/sound-provider";

interface FieldErrors {
  [key: string]: string | undefined;
}

interface AuthCardProps {
  mode: "sign-in" | "sign-up";
}

function validate(mode: "sign-in" | "sign-up", data: FormData): FieldErrors {
  const errors: FieldErrors = {};
  const email = String(data.get("email") ?? "").trim();
  const password = String(data.get("password") ?? "");

  if (!email) errors.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    errors.email = "Enter a valid email address.";

  if (!password) errors.password = "Password is required.";
  else if (password.length < 8)
    errors.password = "Password must be at least 8 characters.";

  if (mode === "sign-up") {
    const name = String(data.get("name") ?? "").trim();
    if (!name) errors.name = "Name is required.";
    else if (name.length < 2) errors.name = "Name is too short.";
  }

  return errors;
}

/**
 * Auth form with real client-side validation.
 *
 * Backend status is disclosed honestly: Supabase authentication requires
 * environment variables that are not configured in this deployment, so
 * submitting shows an informative notice instead of pretending to log in.
 */
export function AuthCard({ mode }: AuthCardProps) {
  const { play } = useSound();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);

  const isSignUp = mode === "sign-up";

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNotices([]);
    const form = e.currentTarget;
    const data = new FormData(form);
    const validation = validate(mode, data);
    setErrors(validation);
    setSubmitted(true);

    if (Object.keys(validation).length > 0) {
      play("incorrect");
      return;
    }

    // Form is valid — but the auth backend is not configured yet.
    play("notify");
    setNotices([
      "Your details look good! Account creation is not yet connected — authentication activates once the Supabase project is linked (see deployment notes). Nothing was sent anywhere.",
    ]);
  };

  return (
    <div className="flex min-h-screen">
      {/* Left: form */}
      <div className="flex w-full flex-col justify-center px-5 py-12 sm:px-10 lg:w-[480px] lg:px-14">
        <Link href="/" className="mb-10 inline-block" aria-label="InvestIQ home">
          <Logo />
        </Link>

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {isSignUp ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isSignUp
            ? "Start learning and practising with virtual money — free."
            : "Sign in to continue your learning journey."}
        </p>

        {/* Backend disclosure — honest, visible before submit */}
        <div className="mt-6 flex gap-3 rounded-xl border border-warning/30 bg-warning/6 px-4 py-3.5">
          <Info className="mt-0.5 size-4 shrink-0 text-warning" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">
              Demo environment:
            </span>{" "}
            authentication is not yet connected. You can explore the full
            product — dashboard, academy and simulator — without an account.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {isSignUp && (
            <div>
              <label
                htmlFor="name"
                className="block text-xs font-medium text-muted-foreground"
              >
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
                  className="w-full rounded-lg border border-input bg-background py-2.5 pl-10 pr-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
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

          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-muted-foreground"
            >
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
                className="w-full rounded-lg border border-input bg-background py-2.5 pl-10 pr-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
                placeholder="you@example.com"
              />
            </div>
            {errors.email && (
              <p id="email-error" className="mt-1.5 text-xs text-negative">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-muted-foreground"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <Lock className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={isSignUp ? "new-password" : "current-password"}
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? "password-error" : undefined}
                className="w-full rounded-lg border border-input bg-background py-2.5 pl-10 pr-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
                placeholder={isSignUp ? "At least 8 characters" : "Your password"}
              />
            </div>
            {errors.password && (
              <p id="password-error" className="mt-1.5 text-xs text-negative">
                {errors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="group flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/90 shadow-[0_0_32px_-12px_rgba(16,223,142,0.7)]"
          >
            {isSignUp ? "Create account" : "Sign in"}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </button>

          {/* Notices */}
          {notices.map((n, i) => (
            <div
              key={i}
              role="status"
              className="flex gap-2.5 rounded-lg border border-primary/40 bg-primary/8 px-4 py-3 text-xs leading-relaxed text-foreground"
            >
              <Info className="mt-0.5 size-4 shrink-0 text-primary" />
              {n}
            </div>
          ))}
        </form>

        <p className="mt-6 text-sm text-muted-foreground">
          {isSignUp ? "Already have an account? " : "New to InvestIQ? "}
          <Link
            href={isSignUp ? "/sign-in" : "/sign-up"}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {isSignUp ? "Sign in" : "Create one free"}
          </Link>
        </p>

        <p className="mt-4 text-xs leading-relaxed text-muted-foreground/70">
          By continuing you agree to our{" "}
          <Link href="/terms" className="underline-offset-4 hover:underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline-offset-4 hover:underline">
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
              <li
                key={item}
                className="flex items-center gap-3 text-sm text-foreground/85"
              >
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
