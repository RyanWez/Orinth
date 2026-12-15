"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { CheckCircle2, RefreshCw, ShieldAlert, X, XCircle } from "lucide-react";
import { Badge, Button, Input, cn } from "@orinth/ui";
import type { AdminOrderDto } from "@orinth/types";
import { formatMoney, formatUsd4 } from "@/lib/pricing-preview";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";

export interface OrderReviewDialogProps {
  order: AdminOrderDto | null;
  onClose: () => void;
}

export function OrderReviewDialog({ order, onClose }: OrderReviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (order) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [order]);

  return (
    <dialog
      ref={dialogRef}
      id="order-review-dialog"
      aria-labelledby="order-review-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
      className="bg-card text-foreground border-border m-auto max-h-[90vh] w-[min(96vw,56rem)] overflow-hidden rounded-2xl border p-0 shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-xs"
    >
      {order && <OrderReviewContent key={order.id} order={order} onClose={onClose} />}
    </dialog>
  );
}

function OrderReviewContent({ order, onClose }: { order: AdminOrderDto; onClose: () => void }) {
  const { reviewPayment, retryFulfillment } = useAdminWorkspace();

  const [reviewNote, setReviewNote] = useState(() => order.paymentSubmission?.reviewNote ?? "");
  const [busyAction, setBusyAction] = useState<"APPROVE" | "REJECT" | "RETRY" | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(
    null,
  );

  const sub = order.paymentSubmission;
  const ful = order.fulfillment;

  const canReviewSlip = sub?.status === "PENDING_REVIEW" && order.status === "PENDING_PAYMENT";
  const canRetryFulfillment = ful?.status === "FAILED" || ful?.status === "QUEUED";

  const handleReview = async (decision: "APPROVE" | "REJECT") => {
    setBusyAction(decision);
    setFeedback(null);
    try {
      await reviewPayment(order.id, {
        decision,
        reviewNote: reviewNote.trim() ? reviewNote.trim() : undefined,
      });
      setFeedback({
        kind: "success",
        text:
          decision === "APPROVE"
            ? "Payment slip approved and fulfillment queued."
            : "Payment slip rejected. Customer can upload a new proof.",
      });
    } catch (error) {
      setFeedback({
        kind: "error",
        text: error instanceof Error ? error.message : "Failed to review payment slip.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetry = async () => {
    setBusyAction("RETRY");
    setFeedback(null);
    try {
      await retryFulfillment(order.id);
      setFeedback({
        kind: "success",
        text: "Fulfillment re-queued for processing.",
      });
    } catch (error) {
      setFeedback({
        kind: "error",
        text: error instanceof Error ? error.message : "Failed to retry fulfillment.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex max-h-[90vh] flex-col">
      <div className="border-border flex items-center justify-between gap-4 border-b px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="order-review-title" className="font-mono text-lg font-extrabold">
              {order.orderNumber}
            </h2>
            <Badge
              variant={
                order.status === "COMPLETED"
                  ? "secondary"
                  : order.status === "FAILED" || order.status === "CANCELLED"
                    ? "destructive"
                    : "outline"
              }
              className={cn(
                "font-mono text-[10px]",
                order.status === "COMPLETED" && "bg-instant-soft text-instant-foreground",
              )}
            >
              {order.status}
            </Badge>
          </div>
          <p className="text-muted-foreground truncate text-xs">
            {order.productName} · {order.offerName} (x{order.quantity})
          </p>
        </div>

        <Button
          id="order-review-close-btn"
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close order review modal"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5">
        {feedback && (
          <div
            role="status"
            className={cn(
              "flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
              feedback.kind === "success"
                ? "border-instant/30 bg-instant-soft text-instant-foreground"
                : "border-destructive/30 bg-destructive/10 text-destructive",
            )}
          >
            {feedback.kind === "success" ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <ShieldAlert className="size-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Left: Payment Slip Proof */}
          <div className="border-border bg-secondary/40 space-y-3 rounded-xl border p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase">Payment Verification</span>
              <Badge variant="outline" className="font-mono text-[10px]">
                {sub ? sub.status : order.paymentMethod}
              </Badge>
            </div>

            {sub ? (
              <div className="space-y-3">
                <div className="border-border bg-card relative mx-auto h-64 w-full overflow-hidden rounded-xl border">
                  <Image
                    src={sub.slipImageUrl}
                    alt={`Payment receipt for ${order.orderNumber}`}
                    fill
                    unoptimized
                    className="object-contain p-1"
                  />
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Method</span>
                    <span className="font-mono font-bold">{sub.paymentMethod}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Transaction Ref</span>
                    <span className="font-mono font-bold">{sub.transactionRef}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Sender Name</span>
                    <span className="font-semibold">{sub.senderName}</span>
                  </div>
                  {sub.senderPhone && (
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Sender Phone</span>
                      <span className="font-mono">{sub.senderPhone}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Submitted Amount</span>
                    <span
                      className={cn(
                        "font-mono font-bold",
                        sub.amount.amountMinor === order.totalPrice.amountMinor
                          ? "text-instant-foreground"
                          : "text-destructive",
                      )}
                    >
                      {formatMoney(sub.amount)}
                    </span>
                  </div>
                  {sub.note && (
                    <p className="text-muted-foreground border-border border-t pt-2">
                      Note: {sub.note}
                    </p>
                  )}
                </div>

                {canReviewSlip && (
                  <div className="border-border space-y-3 border-t pt-3">
                    <div className="space-y-1">
                      <label htmlFor="order-review-note" className="block text-xs font-semibold">
                        Review Note (Optional)
                      </label>
                      <Input
                        id="order-review-note"
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="Verified in KPay merchant app / mismatch reason..."
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        id="order-approve-btn"
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleReview("APPROVE")}
                        className="flex-1"
                      >
                        <CheckCircle2 className="size-3.5" />
                        {busyAction === "APPROVE" ? "Approving..." : "Approve & Fulfill"}
                      </Button>

                      <Button
                        id="order-reject-btn"
                        type="button"
                        variant="destructive"
                        disabled={busyAction !== null}
                        onClick={() => void handleReview("REJECT")}
                      >
                        <XCircle className="size-3.5" />
                        {busyAction === "REJECT" ? "Rejecting..." : "Reject"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground py-8 text-center text-xs">
                {order.paymentMethod === "WALLET"
                  ? "Paid directly via Orinth Wallet balance."
                  : "Waiting for customer to upload transfer slip."}
              </p>
            )}
          </div>

          {/* Right: Order, Target Account & Supplier Fulfillment */}
          <div className="space-y-4">
            <div className="border-border bg-secondary/40 space-y-2.5 rounded-xl border p-4 text-xs">
              <span className="block font-bold uppercase">Order & Pricing Breakdown</span>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Customer Total</span>
                <span className="text-foreground font-mono text-sm font-extrabold">
                  {formatMoney(order.totalPrice)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Wholesale Unit Cost</span>
                <span className="font-mono font-semibold">
                  {formatUsd4(order.supplierUnitCostUsd4)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Supplier / Category</span>
                <span className="font-mono">
                  {order.supplierCode} · {order.externalCategoryId}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">External SKU</span>
                <span className="font-mono">{order.externalOfferId}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Channel</span>
                <span className="font-mono">{order.channel}</span>
              </div>
            </div>

            <div className="border-border bg-secondary/40 space-y-2 rounded-xl border p-4 text-xs">
              <span className="block font-bold uppercase">Target Account Inputs</span>
              {Object.entries(order.targetAccount).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-2">
                  <span className="text-muted-foreground">{key}</span>
                  <span className="font-mono font-bold">{value}</span>
                </div>
              ))}
              {order.contactPhone && (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Contact Phone</span>
                  <span className="font-mono">{order.contactPhone}</span>
                </div>
              )}
            </div>

            <div className="border-border bg-secondary/40 space-y-2.5 rounded-xl border p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase">Supplier Fulfillment</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {ful ? ful.status : "NOT_QUEUED"}
                </Badge>
              </div>

              {ful ? (
                <>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Supplier Order #</span>
                    <span className="font-mono font-bold">{ful.supplierOrderId ?? "—"}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Attempts</span>
                    <span className="font-mono">{ful.attemptCount}</span>
                  </div>
                  {ful.failCode && (
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Fail Code</span>
                      <span className="text-destructive font-mono font-bold">{ful.failCode}</span>
                    </div>
                  )}
                  {ful.failureReason && (
                    <p className="text-destructive rounded-lg bg-red-500/10 p-2 font-medium">
                      {ful.failureReason}
                    </p>
                  )}

                  {canRetryFulfillment && (
                    <Button
                      id="order-retry-fulfillment-btn"
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyAction !== null}
                      onClick={() => void handleRetry()}
                      className="mt-2 w-full"
                    >
                      <RefreshCw
                        className={cn("size-3.5", busyAction === "RETRY" && "animate-spin")}
                      />
                      {busyAction === "RETRY" ? "Re-queueing..." : "Retry Fulfillment"}
                    </Button>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">
                  Fulfillment starts automatically once payment is approved.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
