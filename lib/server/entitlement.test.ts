/**
 * Entitlement token tests (P2): signing, verification, forgery, expiry,
 * installation binding.
 */
import { describe, expect, it } from "vitest";
import {
  mintEntitlementToken,
  verifyEntitlementToken,
} from "@/lib/server/entitlement";

const INSTALL_A = "11111111-1111-4111-8111-111111111111";
const INSTALL_B = "22222222-2222-4222-8222-222222222222";

describe("entitlement tokens", () => {
  it("mints and verifies a valid token", () => {
    const token = mintEntitlementToken({
      installationId: INSTALL_A,
      exp: Math.floor(Date.now() / 1000) + 3600,
      jti: "jti-1",
    });
    expect(token).toBeTruthy();
    const res = verifyEntitlementToken(token, { installationId: INSTALL_A });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.claims.installationId).toBe(INSTALL_A);
      expect(res.claims.plan).toBe("plus");
      expect(res.claims.jti).toBe("jti-1");
    }
  });

  it("rejects a token forged with a different secret", () => {
    const forged = mintEntitlementToken(
      { installationId: INSTALL_A, exp: Math.floor(Date.now() / 1000) + 3600, jti: "x" },
      "attacker-controlled-secret",
    );
    const res = verifyEntitlementToken(forged, { installationId: INSTALL_A });
    expect(res).toEqual({ ok: false, reason: "bad-signature" });
  });

  it("rejects a tampered payload (signature does not cover changes)", () => {
    const token = mintEntitlementToken({
      installationId: INSTALL_A,
      exp: Math.floor(Date.now() / 1000) + 3600,
      jti: "jti-1",
    })!;
    const [v, payload, sig] = token.split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    claims.installationId = INSTALL_B; // attacker swaps the binding
    const tamperedPayload = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
    const res = verifyEntitlementToken(`${v}.${tamperedPayload}.${sig}`, {
      installationId: INSTALL_B,
    });
    expect(res).toEqual({ ok: false, reason: "bad-signature" });
  });

  it("rejects an expired token", () => {
    const token = mintEntitlementToken({
      installationId: INSTALL_A,
      exp: Math.floor(Date.now() / 1000) - 10,
      jti: "jti-1",
    });
    const res = verifyEntitlementToken(token, { installationId: INSTALL_A });
    expect(res).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects a token bound to a different installation (cross-user replay)", () => {
    const token = mintEntitlementToken({
      installationId: INSTALL_A,
      exp: Math.floor(Date.now() / 1000) + 3600,
      jti: "jti-1",
    });
    const res = verifyEntitlementToken(token, { installationId: INSTALL_B });
    expect(res).toEqual({ ok: false, reason: "wrong-installation" });
  });

  it("rejects malformed tokens without throwing", () => {
    for (const bad of [null, undefined, 42, "", "e2.abc.def", "e1.onlytwo", "e1.!!!.!!!", "e1.****.****"]) {
      const res = verifyEntitlementToken(bad, { installationId: INSTALL_A });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(["malformed", "bad-signature"]).toContain(res.reason);
    }
  });
});
