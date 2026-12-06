"use client";

/**
 * Upgrade button + cycle toggle (P3). Shows live entitlement state: when this
 * device already has Plus it degrades to an "active" chip instead of asking
 * for money again. Amounts shown here are display-only — the server price
 * list decides what is actually charged.
 */
import * as React from "react";
import { Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckoutDialog } from "@/components/payments/checkout-dialog";
import { useEntitlement } from "@/components/providers/entitlement-provider";
import { cn } from "@/lib/utils";

interface UpgradeButtonProps {
  defaultCycle?: "monthly" | "annual";
  showToggle?: boolean;
  className?: string;
  size?: "default" | "lg";
}

export function UpgradeButton({
  defaultCycle = "monthly",
  showToggle = true,
  className,
  size = "lg",
}: UpgradeButtonProps) {
  const { entitlement, loading, available } = useEntitlement();
  const [cycle, setCycle] = React.useState<"monthly" | "annual">(defaultCycle);
  const [open, setOpen] = React.useState(false);

  const isPlus = entitlement.active && entitlement.plan === "plus";
  const priceLabel = cycle === "monthly" ? "₹50/month" : "₹499/year";

  // ONE stable return shape: the dialog is always the second child so the
  // free→plus transition never remounts it (a remount would wipe the
  // in-flight success state).
  let content: React.ReactNode;
  if (loading) {
    content = (
      <div className={cn("h-11 w-full animate-pulse rounded-lg bg-muted", className)} aria-hidden="true" />
    );
  } else if (isPlus) {
    content = (
      <div
        className={cn(
          "flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-positive/40 bg-positive/10 text-sm font-semibold text-positive",
          className,
        )}
        data-testid="plus-active-chip"
      >
        <Check className="size-4" aria-hidden="true" />
        Plus active
        {entitlement.validUntil && (
          <span className="font-normal opacity-80">
            · till {new Date(entitlement.validUntil).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
          </span>
        )}
      </div>
    );
  } else {
    content = (
      <div className={cn("space-y-3", className)}>
        {showToggle && (
          <div
            className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-background/60 p-1"
            role="group"
            aria-label="Billing cycle"
          >
            {(["monthly", "annual"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCycle(c)}
                aria-pressed={cycle === c}
                data-testid={`cycle-${c}`}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  cycle === c
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {c === "monthly" ? "Monthly ₹50" : "Annual ₹499"}
              </button>
            ))}
          </div>
        )}

        <Button
          size={size}
          className={cn("w-full gap-2 font-semibold", size === "lg" && "h-11")}
          onClick={() => setOpen(true)}
          disabled={!available}
          data-testid="upgrade-button"
        >
          <Sparkles className="size-4" aria-hidden="true" />
          {available ? `Upgrade — ${priceLabel}` : "Payments unavailable"}
        </Button>
      </div>
    );
  }

  return (
    <>
      {content}
      <CheckoutDialog open={open} onOpenChange={setOpen} cycle={cycle} />
    </>
  );
}
