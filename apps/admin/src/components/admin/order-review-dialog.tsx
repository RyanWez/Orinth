"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { CheckCircle2, ExternalLink, Maximize2, RefreshCw, X, XCircle } from "lucide-react";
import { Badge, Button, Input, useToast, cn } from "@orinth/ui";
import type { AdminOrderDto } from "@orinth/types";
import { closeAnimatedDialog } from "@/lib/dialog-motion";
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

  const requestClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) {
      onClose();
      return;
    }
    void closeAnimatedDialog(dialog, onClose);
  };

  return (
    <dialog
      ref={dialogRef}
      id="order-review-dialog"
      aria-labelledby="order-review-title"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          requestClose();
        }
      }}
      className="orinth-dialog bg-card text-foreground border-border m-auto max-h-[90vh] w-[min(96vw,56rem)] overflow-hidden rounded-2xl border p-0 shadow-2xl"
    >
      {order && <OrderReviewContent key={order.id} order={order} onClose={requestClose} />}
    </dialog>
  );
}

function OrderReviewContent({ order, onClose }: { order: AdminOrderDto; onClose: () => void }) {
  const toast = useToast();
  const { reviewPayment, retryFulfillment } = useAdminWorkspace();
  const noteInputRef = useRef<HTMLInputElement>(null);

  const [reviewNote, setReviewNote] = useState(() => order.paymentSubmission?.reviewNote ?? "");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [slipZoomed, setSlipZoomed] = useState(false);
  const [busyAction, setBusyAction] = useState<"APPROVE" | "REJECT" | "RETRY" | null>(null);

  const sub = order.paymentSubmission;
  const ful = order.fulfillment;

  const canReviewSlip = sub?.status === "PENDING_REVIEW" && order.status === "PENDING_PAYMENT";
  const canRetryFulfillment = ful?.status === "FAILED" || ful?.status === "QUEUED";

  const handleReview = async (decision: "APPROVE" | "REJECT") => {
    const trimmedNote = reviewNote.trim();
    if (decision === "REJECT" && trimmedNote.length === 0) {
      setNoteError("Please enter a short rejection reason so the customer knows what to fix.");
      noteInputRef.current?.focus();
      return;
    }

    setNoteError(null);
    setBusyAction(decision);
    try {
      await reviewPayment(order.id, {
        decision,
        reviewNote: trimmedNote ? trimmedNote : undefined,
      });
      toast.success(
        decision === "APPROVE"
          ? "Payment slip approved and fulfillment queued."
          : "Payment slip rejected. Customer can upload a new proof.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to review payment slip.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetry = async () => {
    setBusyAction("RETRY");
    try {
      await retryFulfillment(order.id);
      toast.success("Fulfillment re-queued for processing.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to retry fulfillment.");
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
                <div className="border-border bg-card relative mx-auto overflow-hidden rounded-xl border">
                  <button
                    type="button"
                    onClick={() => setSlipZoomed((prev) => !prev)}
                    aria-label={slipZoomed ? "Shrink receipt preview" : "Expand receipt preview"}
                    className={cn(
                      "relative block w-full cursor-zoom-in transition-all",
                      slipZoomed ? "h-[28rem] cursor-zoom-out" : "h-64",
                    )}
                  >
                    <Image
                      src={sub.slipImageUrl}
                      alt={`Payment receipt for ${order.orderNumber}`}
                      fill
                      unoptimized
                      className="object-contain p-1"
                    />
                  </button>
                  <div className="border-border bg-secondary/60 flex items-center justify-between gap-2 border-t px-3 py-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSlipZoomed((prev) => !prev)}
                      className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 font-medium"
                    >
                      <Maximize2 className="size-3" />
                      {slipZoomed ? "Compact View" : "Zoom Receipt"}
                    </button>
                    <a
                      href={sub.slipImageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary inline-flex items-center gap-1 font-semibold hover:underline"
                    >
                      Open Full Image
                      <ExternalLink className="size-3" />
                    </a>
                  </div>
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
                        Review Note (Required if rejecting)
                      </label>
                      <Input
                        ref={noteInputRef}
                        id="order-review-note"
                        value={reviewNote}
                        onChange={(e) => {
                          setReviewNote(e.target.value);
                          if (noteError && e.target.value.trim().length > 0) {
                            setNoteError(null);
                          }
                        }}
                        aria-invalid={Boolean(noteError)}
                        aria-describedby={noteError ? "order-review-note-error" : undefined}
                        placeholder="Verified in KPay merchant app / mismatch reason..."
                      />
                      {noteError && (
                        <p
                          id="order-review-note-error"
                          className="text-destructive text-[11px] font-medium"
                        >
                          {noteError}
                        </p>
                      )}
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
                  {(ful.status === "QUEUED" || ful.status === "SUBMITTED") && (
                    <div className="border-primary/25 bg-accent/60 text-accent-foreground flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-semibold">
                      <RefreshCw className="size-3.5 animate-spin" />
                      <span>
                        {ful.status === "SUBMITTED"
                          ? "Submitted to supplier — polling status live..."
                          : "Queued for BullMQ worker pickup — updating automatically..."}
                      </span>
                    </div>
                  )}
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
