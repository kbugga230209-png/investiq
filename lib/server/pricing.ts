/**
 * Server-side price list (P2). Amounts are ALWAYS chosen here, never taken
 * from the client — a client-supplied amount is ignored by the API.
 */

export type PlanId = "plus";
export type BillingCycle = "monthly" | "annual";

export interface PlanPrice {
  plan: PlanId;
  cycle: BillingCycle;
  amountPaise: number;
  currency: "INR";
  validityDays: number;
}

export const PLANS: Record<PlanId, Record<BillingCycle, PlanPrice>> = {
  plus: {
    // Approved alignment (P2 review): matches the public pricing page
    // ₹50/mo · ₹499/yr (docs/architecture/P0-AUDIT.md §pricing).
    monthly: { plan: "plus", cycle: "monthly", amountPaise: 5000, currency: "INR", validityDays: 30 },
    annual: { plan: "plus", cycle: "annual", amountPaise: 49900, currency: "INR", validityDays: 365 },
  },
};

export function planPrice(plan: string | undefined, cycle: string | undefined): PlanPrice | null {
  const p: PlanId = plan === "plus" || plan === undefined ? "plus" : null as never;
  if (plan !== undefined && plan !== "plus") return null;
  if (cycle !== undefined && cycle !== "monthly" && cycle !== "annual") return null;
  return PLANS[p ?? "plus"][cycle === "annual" ? "annual" : "monthly"];
}
