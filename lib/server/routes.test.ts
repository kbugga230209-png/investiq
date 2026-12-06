/**
 * API route tests (P2): unauthorized requests, signature failures, cross-user
 * access, server-side pricing, entitlement responses, secret handling.
 * Route handlers are invoked directly with standard Request objects.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { POST as createOrderRoute } from "@/app/api/payments/order/route";
import { POST as verifyRoute } from "@/app/api/payments/verify/route";
import { GET as entitlementsRoute } from "@/app/api/entitlements/route";
import { POST as webhookRoute } from "@/app/api/webhooks/razorpay/route";
import { entitlementSecret, razorpayKeySecret } from "@/lib/server/config";
import {
  createPaymentsDb,
  resetPaymentsDbForTests,
} from "@/lib/server/db";
import { verifyEntitlementToken } from "@/lib/server/entitlement";
import { resetRateLimitsForTests } from "@/lib/server/rate-limit";
import { signCheckout, signWebhookBody } from "@/lib/server/razorpay";

const A = "aaaaaaaa-1111-4111-8111-111111111111";
const B = "bbbbbbbb-2222-4222-8222-222222222222";

function post(
  url: string,
  opts: { installation?: string | null; body?: unknown } = {},
): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.installation) headers["x-investiq-installation"] = opts.installation;
  return new Request(`http://localhost${url}`, {
    method: "POST",
    headers,
    body: JSON.stringify(opts.body ?? {}),
  });
}

function get(url: string, installation?: string | null): Request {
  const headers: Record<string, string> = {};
  if (installation) headers["x-investiq-installation"] = installation;
  return new Request(`http://localhost${url}`, { method: "GET", headers });
}

async function createOrder(installation = A, body: unknown = { plan: "plus", cycle: "monthly" }) {
  const res = await createOrderRoute(post("/api/payments/order", { installation, body }));
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

beforeEach(() => {
  resetPaymentsDbForTests();
  resetRateLimitsForTests();
});

describe("POST /api/payments/order", () => {
  it("rejects requests without a valid installation identity", async () => {
    expect((await createOrderRoute(post("/api/payments/order"))).status).toBe(401);
    expect(
      (await createOrderRoute(post("/api/payments/order", { installation: "not-a-uuid" }))).status,
    ).toBe(401);
  });

  it("uses the server price list — client-supplied amounts are ignored", async () => {
    const { status, json } = await createOrder(A, {
      plan: "plus",
      cycle: "monthly",
      amountPaise: 100, // hostile client
      plan_tier: "enterprise",
    });
    expect(status).toBe(200);
    expect(json.amountPaise).toBe(29900);
    expect(json.currency).toBe("INR");
    expect(String(json.orderId)).toMatch(/^order_/);
    expect(json.mock).toBe(true);
  });

  it("rejects unknown plans", async () => {
    const { status } = await createOrder(A, { plan: "enterprise" });
    expect(status).toBe(400);
  });

  it("rate-limits repeated order creation per installation", async () => {
    let limited = false;
    for (let i = 0; i < 12; i++) {
      const res = await createOrderRoute(
        post("/api/payments/order", { installation: A, body: { plan: "plus" } }),
      );
      if (res.status === 429) {
        limited = true;
        break;
      }
    }
    expect(limited).toBe(true);
  });

  it("never leaks server secrets in responses", async () => {
    const { json } = await createOrder();
    const raw = JSON.stringify(json);
    expect(raw).not.toContain(entitlementSecret());
    expect(raw).not.toContain(razorpayKeySecret());
    expect(raw).not.toContain(process.env.SUPABASE_SERVICE_ROLE_KEY ?? "\u0000-absent");
    expect(Object.keys(json)).not.toContain("secret");
  });
});

describe("POST /api/payments/verify", () => {
  async function ownedOrder() {
    const { json } = await createOrder();
    const orderId = String(json.orderId);
    const paymentId = "pay_test_1";
    const signature = signCheckout(orderId, paymentId)!;
    return { orderId, paymentId, signature };
  }

  it("requires identity, known order, ownership and a valid signature", async () => {
    const { orderId, paymentId, signature } = await ownedOrder();

    // No installation header
    expect(
      (
        await verifyRoute(
          post("/api/payments/verify", { body: { orderId, paymentId, signature } }),
        )
      ).status,
    ).toBe(401);

    // Unknown order
    expect(
      (
        await verifyRoute(
          post("/api/payments/verify", {
            installation: A,
            body: { orderId: "order_does_not_exist", paymentId, signature },
          }),
        )
      ).status,
    ).toBe(404);

    // Cross-user: installation B tries to verify A's order
    const cross = await verifyRoute(
      post("/api/payments/verify", {
        installation: B,
        body: { orderId, paymentId, signature },
      }),
    );
    expect(cross.status).toBe(403);

    // Invalid signature (forged payment proof)
    const forged = await verifyRoute(
      post("/api/payments/verify", {
        installation: A,
        body: { orderId, paymentId, signature: "f".repeat(64) },
      }),
    );
    expect(forged.status).toBe(401);

    // Missing fields
    expect(
      (await verifyRoute(post("/api/payments/verify", { installation: A, body: {} }))).status,
    ).toBe(400);
  });

  it("verifies a genuine payment and issues a verifiable entitlement token", async () => {
    const { orderId, paymentId, signature } = await ownedOrder();
    const res = await verifyRoute(
      post("/api/payments/verify", { installation: A, body: { orderId, paymentId, signature } }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.ok).toBe(true);
    expect((json.entitlement as { plan: string }).plan).toBe("plus");

    const token = String(json.token);
    const check = verifyEntitlementToken(token, { installationId: A });
    expect(check.ok).toBe(true);
    // Token is bound to A — B cannot use it.
    expect(verifyEntitlementToken(token, { installationId: B })).toEqual({
      ok: false,
      reason: "wrong-installation",
    });

    const db = createPaymentsDb();
    expect((await db.getOrderByRzpId(orderId))?.status).toBe("paid");
    expect((await db.getEntitlement(A))?.plan).toBe("plus");

    // Idempotent re-verification returns 200 with a fresh valid token.
    const again = await verifyRoute(
      post("/api/payments/verify", { installation: A, body: { orderId, paymentId, signature } }),
    );
    expect(again.status).toBe(200);
    const json2 = (await again.json()) as Record<string, unknown>;
    expect(verifyEntitlementToken(String(json2.token), { installationId: A }).ok).toBe(true);
  });

  it("does not leak secrets in verification responses", async () => {
    const { orderId, paymentId, signature } = await ownedOrder();
    const res = await verifyRoute(
      post("/api/payments/verify", { installation: A, body: { orderId, paymentId, signature } }),
    );
    const raw = JSON.stringify(await res.json());
    expect(raw).not.toContain(entitlementSecret());
    expect(raw).not.toContain(razorpayKeySecret());
  });
});

describe("GET /api/entitlements", () => {
  it("requires the installation identity", async () => {
    expect((await entitlementsRoute(get("/api/entitlements"))).status).toBe(401);
    expect(
      (await entitlementsRoute(get("/api/entitlements", "nope"))).status,
    ).toBe(401);
  });

  it("returns free (no token) for a fresh installation", async () => {
    const res = await entitlementsRoute(get("/api/entitlements", A));
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.plan).toBe("free");
    expect(json.active).toBe(false);
    expect(json.token).toBeNull();
  });

  it("isolates installations: A never sees B's plus entitlement", async () => {
    // B pays and becomes plus.
    const orderB = await createOrder(B);
    const orderId = String(orderB.json.orderId);
    const paymentId = "pay_b";
    await verifyRoute(
      post("/api/payments/verify", {
        installation: B,
        body: { orderId, paymentId, signature: signCheckout(orderId, paymentId)! },
      }),
    );

    const resB = await entitlementsRoute(get("/api/entitlements", B));
    const jsonB = (await resB.json()) as Record<string, unknown>;
    expect(jsonB.plan).toBe("plus");
    expect(jsonB.active).toBe(true);
    expect(jsonB.token).toBeTruthy();

    const resA = await entitlementsRoute(get("/api/entitlements", A));
    const jsonA = (await resA.json()) as Record<string, unknown>;
    expect(jsonA.plan).toBe("free");
    expect(jsonA.active).toBe(false);
    expect(jsonA.token).toBeNull();
    expect(JSON.stringify(jsonA)).not.toContain(String(jsonB.token));
  });

  it("treats an expired entitlement as free with no token", async () => {
    const db = createPaymentsDb();
    await db.upsertCustomer(A);
    await db.putEntitlement({
      installationId: A,
      plan: "plus",
      validUntil: new Date(Date.now() - 1000).toISOString(), // expired
      sourceEvent: "test",
      jti: "jti-expired",
      updatedAt: new Date().toISOString(),
    });
    const json = (await (await entitlementsRoute(get("/api/entitlements", A))).json()) as Record<
      string,
      unknown
    >;
    expect(json.plan).toBe("free");
    expect(json.active).toBe(false);
    expect(json.token).toBeNull();
  });
});

describe("POST /api/webhooks/razorpay (route level)", () => {
  it("rejects unsigned webhooks and processes signed duplicates idempotently", async () => {
    const raw = JSON.stringify({
      id: "evt_route_1",
      event: "subscription.activated",
      payload: { subscription: { entity: { id: "sub_route" } } },
    });

    const unsigned = await webhookRoute(
      new Request("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        body: raw,
        headers: { "content-type": "application/json" },
      }),
    );
    expect(unsigned.status).toBe(401);

    const signed = () =>
      new Request("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        body: raw,
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": signWebhookBody(raw)!,
        },
      });

    const first = await webhookRoute(signed());
    expect(first.status).toBe(200);
    const firstJson = (await first.json()) as Record<string, unknown>;
    expect(firstJson.duplicate).toBe(false);

    const second = await webhookRoute(signed());
    expect(second.status).toBe(200);
    const secondJson = (await second.json()) as Record<string, unknown>;
    expect(secondJson.duplicate).toBe(true);
  });
});
