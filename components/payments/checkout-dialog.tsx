"use client";

/**
 * InvestIQ Plus checkout (P3) — Razorpay TEST MODE.
 *
 * Flow: create server order → Razorpay hand-off → verify signature server-side
 * → entitlement granted → provider refreshes (persists across reloads).
 *
 * Two hand-off modes, chosen by the server order response:
 *  - `mock: true` (current: no Razorpay account configured) → a clearly
 *    labelled TEST checkout simulator. The paymentId + signature are minted
 *    and signed BY THE SERVER (`/api/payments/test-checkout`); the client
 *    still passes the independent `/api/payments/verify` check.
 *  - `mock: false` (real test/live credentials configured later) → genuine
 *    Razorpay Checkout.js; handler reports the callback for verification.
 *
 * No amount, plan or signature ever travels from the client to the server.
 */
import * as React from "react";
import {
  CheckCircle2,
  XCircle,
  Info,
  Loader2,
  ShieldCheck,
  CreditCard,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useEntitlement, type OrderInfo } from "@/components/providers/entitlement-provider";
import { formatINR } from "@/lib/format";
import { playSound } from "@/lib/sfx";

const RAZORPAY_CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadRazorpayScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  const w = window as Window & { Razorpay?: unknown };
  if (w.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${RAZORPAY_CHECKOUT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("razorpay checkout failed to load")));
      return;
    }
    const el = document.createElement("script");
    el.src = RAZORPAY_CHECKOUT_SRC;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("razorpay checkout failed to load"));
    document.body.appendChild(el);
  });
}

interface CheckoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cycle: "monthly" | "annual";
}

export function CheckoutDialog({ open, onOpenChange, cycle }: CheckoutDialogProps) {
  const { paymentPhase, paymentError, setPaymentPhase, setPaymentError, createOrder, testCheckout, verifyPayment } =
    useEntitlement();
  const [order, setOrder] = React.useState<OrderInfo | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  const reset = React.useCallback(() => {
    setOrder(null);
    setPaymentError(null);
    setPaymentPhase("idle");
  }, [setPaymentError, setPaymentPhase]);

  const close = React.useCallback(
    (next: boolean) => {
      onOpenChange(next);
      if (!next) reset();
    },
    [onOpenChange, reset],
  );

  // Kick off order creation when the dialog opens (and on each retry).
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPaymentError(null);
    setPaymentPhase("creating");
    (async () => {
      try {
        const created = await createOrder(cycle);
        if (!cancelled) setOrder(created);
      } catch (err) {
        if (!cancelled) {
          setPaymentPhase("failed");
          setPaymentError(err instanceof Error ? err.message : "order creation failed");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, cycle, attempt, createOrder, setPaymentPhase, setPaymentError]);

  const onSuccessOutcome = React.useCallback(
    async (orderId: string, paymentId: string, signature: string) => {
      try {
        await verifyPayment(orderId, paymentId, signature);
        playSound("success");
      } catch (err) {
        setPaymentPhase("failed");
        setPaymentError(err instanceof Error ? err.message : "verification failed");
        playSound("incorrect");
      }
    },
    [verifyPayment, setPaymentPhase, setPaymentError],
  );

  const handleSimulated = React.useCallback(
    async (outcome: "success" | "failed" | "cancelled") => {
      if (!order) return;
      setPaymentError(null);
      try {
        const result = await testCheckout(order.orderId, outcome);
        if (result.outcome === "success" && result.paymentId && result.signature) {
          await onSuccessOutcome(result.orderId, result.paymentId, result.signature);
        } else if (result.outcome === "failed") {
          setPaymentPhase("failed");
          playSound("incorrect");
        } else {
          setPaymentPhase("cancelled");
        }
      } catch (err) {
        setPaymentPhase("failed");
        setPaymentError(err instanceof Error ? err.message : "checkout failed");
      }
    },
    [order, testCheckout, onSuccessOutcome, setPaymentPhase, setPaymentError],
  );

  // Genuine Razorpay Checkout path (used only when the server says mock:false).
  const handleRealCheckout = React.useCallback(async () => {
    if (!order) return;
    setPaymentError(null);
    try {
      await loadRazorpayScript();
      const w = window as Window & {
        Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
      };
      if (!w.Razorpay) throw new Error("razorpay checkout unavailable");
      const rzp = new w.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        name: "InvestIQ",
        description: `Plus ${order.cycle} plan`,
        theme: { color: "#10df8e" },
        modal: {
          ondismiss: () => setPaymentPhase("cancelled"),
        },
        handler: (res: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          void onSuccessOutcome(res.razorpay_order_id, res.razorpay_payment_id, res.razorpay_signature);
        },
      });
      setPaymentPhase("checkout");
      rzp.open();
    } catch (err) {
      setPaymentPhase("failed");
      setPaymentError(err instanceof Error ? err.message : "checkout failed to open");
    }
  }, [order, onSuccessOutcome, setPaymentPhase, setPaymentError]);

  const amountLabel = order ? formatINR(order.amountPaise / 100) : "—";
  const retry = React.useCallback(() => {
    setOrder(null);
    setAttempt((a) => a + 1); // re-runs the creation effect
  }, []);

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md" aria-describedby="checkout-desc">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="size-4 text-primary" aria-hidden="true" />
            Upgrade to InvestIQ Plus
          </DialogTitle>
          <DialogDescription id="checkout-desc">
            {cycle === "monthly" ? "Monthly" : "Annual"} plan ·{" "}
            {cycle === "monthly" ? "₹50.00" : "₹499.00"} — cancel anytime.
          </DialogDescription>
        </DialogHeader>

        {/* TEST MODE banner — always visible while the simulator is in play */}
        {order?.mock && paymentPhase !== "successful" && (
          <p
            data-testid="test-mode-banner"
            className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-warning"
          >
            Razorpay test mode · no real money
          </p>
        )}

        <div className="space-y-4" data-testid="checkout-body">
          {/* ---- creating ---- */}
          {paymentPhase === "creating" && (
            <div className="flex flex-col items-center gap-3 py-6" data-testid="state-pending">
              <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">Creating secure order…</p>
            </div>
          )}

          {/* ---- checkout (mock or real) ---- */}
          {paymentPhase === "checkout" && order && (
            <div className="space-y-4" data-testid="state-checkout">
              <div className="rounded-xl border border-border bg-background/60 p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-muted-foreground">Amount</span>
                  <span className="font-mono text-lg font-semibold text-foreground tnum" data-testid="checkout-amount">
                    {amountLabel}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-3">
                  <span className="shrink-0 text-sm text-muted-foreground">Order</span>
                  <span className="truncate font-mono text-xs text-muted-foreground" title={order.orderId}>
                    {order.orderId}
                  </span>
                </div>
              </div>

              {order.mock ? (
                <div className="space-y-2">
                  <Button
                    className="w-full"
                    size="lg"
                    onClick={() => void handleSimulated("success")}
                    data-testid="pay-success"
                  >
                    Pay {amountLabel}
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      onClick={() => void handleSimulated("failed")}
                      data-testid="pay-fail"
                    >
                      Simulate failure
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => void handleSimulated("cancelled")}
                      data-testid="pay-cancel"
                    >
                      Cancel
                    </Button>
                  </div>
                  <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                    Test checkout — signs and verifies exactly like Razorpay,
                    without a card or charge.
                  </p>
                </div>
              ) : (
                <Button className="w-full" size="lg" onClick={() => void handleRealCheckout()} data-testid="pay-real">
                  Pay with Razorpay
                </Button>
              )}
            </div>
          )}

          {/* ---- verifying ---- */}
          {paymentPhase === "verifying" && (
            <div className="flex flex-col items-center gap-3 py-6" data-testid="state-verifying">
              <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">Verifying payment signature…</p>
            </div>
          )}

          {/* ---- successful ---- */}
          {paymentPhase === "successful" && (
            <div className="flex flex-col items-center gap-3 py-4 text-center" data-testid="state-success">
              <CheckCircle2 className="size-10 text-positive" aria-hidden="true" />
              <div>
                <p className="text-base font-semibold text-foreground">Payment successful</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  InvestIQ Plus is active on this device — it survives refresh
                  and reload.
                </p>
              </div>
              <Button className="mt-1 w-full" onClick={() => close(false)} data-testid="success-close">
                Done
              </Button>
            </div>
          )}

          {/* ---- failed ---- */}
          {paymentPhase === "failed" && (
            <div className="flex flex-col items-center gap-3 py-4 text-center" data-testid="state-failed">
              <XCircle className="size-10 text-destructive" aria-hidden="true" />
              <div>
                <p className="text-base font-semibold text-foreground">Payment failed</p>
                <p className="mt-1 text-sm text-muted-foreground" data-testid="failed-reason">
                  {paymentError ?? "No money was moved. You can try again."}
                </p>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={retry} data-testid="retry-payment">
                  Try again
                </Button>
                <Button variant="ghost" onClick={() => close(false)}>
                  Close
                </Button>
              </div>
            </div>
          )}

          {/* ---- cancelled ---- */}
          {paymentPhase === "cancelled" && (
            <div className="flex flex-col items-center gap-3 py-4 text-center" data-testid="state-cancelled">
              <Info className="size-10 text-muted-foreground" aria-hidden="true" />
              <div>
                <p className="text-base font-semibold text-foreground">Checkout cancelled</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Nothing was charged. Your order stays open if you change your mind.
                </p>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={retry} data-testid="retry-after-cancel">
                  Back to checkout
                </Button>
                <Button variant="ghost" onClick={() => close(false)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </div>

        <p className="flex items-start gap-2 border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
          Amounts and entitlements are computed on the server; signatures are
          re-verified before access is granted.
        </p>
      </DialogContent>
    </Dialog>
  );
}
