/**
 * Pricing tests (P2 review task 1).
 *
 * FINDING (do NOT change without approval): the server price list currently
 * holds ₹299.00/mo (29,900 paise) and ₹2,999.00/yr (299,900 paise) — a P2
 * placeholder that CONTRADICTS the public pricing page (₹50/mo · ₹499/yr,
 * see docs/architecture/P0-AUDIT.md §pricing). These tests PIN the current
 * values so any change is a deliberate, reviewed act.
 *
 * They also prove: every plan×cycle always produces its server-configured
 * amount and currency, and arbitrary client-supplied amounts are ignored.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { POST as createOrderRoute } from "@/app/api/payments/order/route";
import { PLANS, planPrice } from "@/lib/server/pricing";
import { createRazorpayOrder } from "@/lib/server/razorpay";
import { resetPaymentsDbForTests } from "@/lib/server/db";
import { resetRateLimitsForTests } from "@/lib/server/rate-limit";

beforeEach(() => {
  resetPaymentsDbForTests();
  resetRateLimitsForTests();
});

function uuid(n: number): string {
  const hex = n.toString(16).padStart(8, "0");
  return `${hex}-0000-4000-8000-${hex}00000000`.slice(0, 36);
}

async function orderAs(installation: string, body: unknown) {
  const res = await createOrderRoute(
    new Request("http://localhost/api/payments/order", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-investiq-installation": installation,
      },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

describe("server-side pricing configuration", () => {
  it("pins the CURRENT configured amounts (changing them requires approval)", () => {
    // ← Review finding: intended public pricing is ₹50/mo · ₹499/yr.
    //   These asserts freeze today's values; update ONLY with sign-off.
    expect(PLANS.plus.monthly.amountPaise).toBe(29900); // ₹299.00
    expect(PLANS.plus.annual.amountPaise).toBe(299900); // ₹2,999.00
    expect(PLANS.plus.monthly.currency).toBe("INR");
    expect(PLANS.plus.annual.currency).toBe("INR");
    expect(PLANS.plus.monthly.validityDays).toBe(30);
    expect(PLANS.plus.annual.validityDays).toBe(365);
  });

  it("every plan × cycle generates exactly its configured amount", async () => {
    for (const cycle of ["monthly", "annual"] as const) {
      const price = planPrice("plus", cycle);
      expect(price).not.toBeNull();
      expect(price!.amountPaise).toBe(PLANS.plus[cycle].amountPaise);
      expect(price!.currency).toBe("INR");

      // Mock order creation carries the same configured amount + currency.
      const order = await createRazorpayOrder({
        amountPaise: price!.amountPaise,
        currency: price!.currency,
        receipt: `test_${cycle}`,
      });
      expect(order.amount).toBe(PLANS.plus[cycle].amountPaise);
      expect(order.currency).toBe("INR");
    }
  });

  it("rejects unknown plans/cycles instead of guessing a price", () => {
    expect(planPrice("enterprise", undefined)).toBeNull();
    expect(planPrice("plus", "weekly")).toBeNull();
    expect(planPrice(undefined, "lifetime")).toBeNull();
  });
});

describe("client-supplied amounts are ignored (route level)", () => {
  const hostileBodies = [
    { plan: "plus", cycle: "monthly", amountPaise: 1 },
    { plan: "plus", cycle: "monthly", amount: 999999999 },
    { plan: "plus", cycle: "monthly", price: 0, amountPaise: -5000 },
    { plan: "plus", cycle: "monthly", amountPaise: "5000" },
    { plan: "plus", cycle: "annual", amountPaise: 100 }, // tries annual at monthly-ish price
    { plan: "plus", cycle: "annual", amountPaise: 49900 }, // client's intended price
    { cycle: "monthly", amountPaise: 5000 },
    { amountPaise: 12345 },
  ];

  it.each(hostileBodies)("body %j → configured amount only", async (body) => {
    const cycle = (body.cycle as "monthly" | "annual" | undefined) ?? "monthly";
    const expected = PLANS.plus[cycle].amountPaise;
    const { status, json } = await orderAs(uuid(Math.floor(Math.random() * 1e9)), body);
    expect(status).toBe(200);
    expect(json.amountPaise).toBe(expected);
    expect(json.currency).toBe("INR");
    expect(json.cycle).toBe(cycle);
  });

  it("the created order row stores the server-configured amount", async () => {
    const inst = uuid(424242);
    const { json } = await orderAs(inst, { plan: "plus", cycle: "annual" });
    // (Row persistence itself is covered by verify/webhook flows; here we
    // assert the API response matches config exactly.)
    expect(json.amountPaise).toBe(PLANS.plus.annual.amountPaise);
    expect(json.plan).toBe("plus");
  });
});
