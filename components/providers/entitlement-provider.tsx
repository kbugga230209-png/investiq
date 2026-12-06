"use client";

/**
 * Entitlement + payment state for the whole app (P3).
 *
 * - Reads the device installation id from IndexedDB (P1 meta) and calls
 *   `GET /api/entitlements` on mount → Plus access survives refresh, reload
 *   and returning to the app (rows live server-side, keyed by installation).
 * - Owns the checkout API calls: create order → test checkout → verify.
 * - Surfaces payment states (pending/success/failed/cancelled) and the
 *   `restored` signal (Plus found active on initial load).
 * - Never stores secrets: responses carry at most a server-signed token
 *   the client could not forge anyway.
 */
import * as React from "react";
import { getInstallationId } from "@/lib/persistence";

/** Which auth backend the server is running (from /api/auth/session). */
export type AuthBackendMode = "supabase" | "dev" | "unavailable";

export interface AuthAccountInfo {
  id: string;
  email: string;
  emailVerified: boolean;
}

export type PaymentPhase =
  | "idle"
  | "creating"
  | "checkout"
  | "verifying"
  | "successful"
  | "failed"
  | "cancelled";

export interface SubscriptionInfo {
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
}

export interface EntitlementSnapshot {
  plan: "free" | "plus";
  active: boolean;
  validUntil: string | null;
  token: string | null;
  subscription: SubscriptionInfo | null;
}

export interface OrderInfo {
  orderId: string;
  amountPaise: number;
  currency: string;
  plan: string;
  cycle: "monthly" | "annual";
  mock: boolean;
  keyId: string;
}

export interface CheckoutResult {
  outcome: "success" | "failed" | "cancelled";
  orderId: string;
  paymentId?: string;
  signature?: string;
}

interface EntitlementContextValue {
  loading: boolean;
  available: boolean;
  /** Authenticated account (P2.5) — null when signed out. */
  account: AuthAccountInfo | null;
  /** Server auth mode for honest UI disclosure; null until first fetch. */
  authBackend: AuthBackendMode | null;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  entitlement: EntitlementSnapshot;
  /** True when the initial load found an active Plus entitlement. */
  restored: boolean;
  paymentPhase: PaymentPhase;
  paymentError: string | null;
  setPaymentPhase: (p: PaymentPhase) => void;
  setPaymentError: (msg: string | null) => void;
  refresh: () => Promise<void>;
  createOrder: (cycle: "monthly" | "annual") => Promise<OrderInfo>;
  testCheckout: (orderId: string, outcome: "success" | "failed" | "cancelled") => Promise<CheckoutResult>;
  verifyPayment: (orderId: string, paymentId: string, signature: string) => Promise<void>;
}

const FREE: EntitlementSnapshot = {
  plan: "free",
  active: false,
  validUntil: null,
  token: null,
  subscription: null,
};

const EntitlementContext = React.createContext<EntitlementContextValue | null>(null);

async function apiCall<T>(path: string, init?: RequestInit): Promise<T> {
  const installationId = await getInstallationId();
  const res = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-investiq-installation": installationId,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    const err = new Error(body?.error ?? `request failed (${res.status})`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return body;
}

export function EntitlementProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = React.useState(true);
  const [available, setAvailable] = React.useState(true);
  const [entitlement, setEntitlement] = React.useState<EntitlementSnapshot>(FREE);
  const [restored, setRestored] = React.useState(false);
  const [paymentPhase, setPaymentPhase] = React.useState<PaymentPhase>("idle");
  const [paymentError, setPaymentError] = React.useState<string | null>(null);
  const [account, setAccount] = React.useState<AuthAccountInfo | null>(null);
  const [authBackend, setAuthBackend] = React.useState<AuthBackendMode | null>(null);
  const initialLoadDone = React.useRef(false);

  const refresh = React.useCallback(async () => {
    try {
      const data = await apiCall<{
        plan: "free" | "plus";
        active: boolean;
        validUntil: string | null;
        token: string | null;
        subscription: SubscriptionInfo | null;
      }>("/api/entitlements");
      setEntitlement({
        plan: data.plan,
        active: data.active,
        validUntil: data.validUntil,
        token: data.token,
        subscription: data.subscription,
      });
      setAvailable(true);
      if (!initialLoadDone.current) {
        initialLoadDone.current = true;
        setRestored(data.active && data.plan === "plus");
      }
    } catch {
      // 503/网络 — payments backend unavailable; keep last known state.
      setAvailable(false);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshSession = React.useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      const body = (await res.json()) as {
        account: AuthAccountInfo | null;
        backend?: AuthBackendMode;
      };
      setAccount(body.account ?? null);
      setAuthBackend(body.backend ?? null);
    } catch {
      setAccount(null);
    }
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
    } catch {
      // cookie clear may have failed — drop local state regardless
    }
    setAccount(null);
    // Entitlements re-resolve to this device's (anonymous) scope. Local
    // IndexedDB data is NEVER touched by logout (P1 local-first rule).
    await refresh();
  }, [refresh]);

  React.useEffect(() => {
    // Initial session + entitlement fetch on mount (async — setState runs
    // only after the network `await`, never synchronously in the effect).
    void (async () => {
      await refreshSession();
      await refresh();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createOrder = React.useCallback(async (cycle: "monthly" | "annual"): Promise<OrderInfo> => {
    setPaymentPhase("creating");
    setPaymentError(null);
    const data = await apiCall<OrderInfo>("/api/payments/order", {
      method: "POST",
      body: JSON.stringify({ plan: "plus", cycle }),
    });
    setPaymentPhase("checkout");
    return data;
  }, []);

  const testCheckout = React.useCallback(
    async (orderId: string, outcome: "success" | "failed" | "cancelled"): Promise<CheckoutResult> => {
      return apiCall<CheckoutResult>("/api/payments/test-checkout", {
        method: "POST",
        body: JSON.stringify({ orderId, outcome }),
      });
    },
    [],
  );

  const verifyPayment = React.useCallback(
    async (orderId: string, paymentId: string, signature: string): Promise<void> => {
      setPaymentPhase("verifying");
      await apiCall("/api/payments/verify", {
        method: "POST",
        body: JSON.stringify({ orderId, paymentId, signature }),
      });
      await refresh();
      setPaymentPhase("successful");
    },
    [refresh],
  );

  const value = React.useMemo<EntitlementContextValue>(
    () => ({
      loading,
      available,
      account,
      authBackend,
      refreshSession,
      logout,
      entitlement,
      restored,
      paymentPhase,
      paymentError,
      setPaymentPhase,
      setPaymentError,
      refresh,
      createOrder,
      testCheckout,
      verifyPayment,
    }),
    [
      loading,
      available,
      account,
      authBackend,
      refreshSession,
      logout,
      entitlement,
      restored,
      paymentPhase,
      paymentError,
      refresh,
      createOrder,
      testCheckout,
      verifyPayment,
    ],
  );

  return <EntitlementContext.Provider value={value}>{children}</EntitlementContext.Provider>;
}

export function useEntitlement(): EntitlementContextValue {
  const ctx = React.useContext(EntitlementContext);
  if (!ctx) throw new Error("useEntitlement must be used within EntitlementProvider");
  return ctx;
}
