"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Skeleton,
  cn,
} from "@orinth/ui";
import type { PublicOrderDto } from "@orinth/types";
import { formatMoney } from "@/lib/money";
import {
  fetchOrder,
  fetchPaymentMethods,
  submitOrderPaymentSlip,
  uploadOrderSlipImage,
} from "@/lib/order-api";
import { Navbar } from "./navbar";

export interface OrderTrackingViewProps {
  orderIdOrNumber: string;
  trackingToken?: string;
}

const PROGRESS_STEPS = [
  { key: "CREATED", label: "Order Created" },
  { key: "PAID", label: "Payment Verified" },
  { key: "PROCESSING", label: "Top-Up Processing" },
  { key: "COMPLETED", label: "Delivered" },
] as const;

function resolveStepIndex(order: PublicOrderDto): number {
  switch (order.status) {
    case "PENDING_PAYMENT":
      return 0;
    case "PAID":
      return 1;
    case "PROCESSING":
      return 2;
    case "COMPLETED":
      return 3;
    case "FAILED":
    case "REFUNDED":
    case "CANCELLED":
      return order.paidAt ? 2 : 0;
  }
}

export function OrderTrackingView({ orderIdOrNumber, trackingToken }: OrderTrackingViewProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);
  const [copiedTrackingLink, setCopiedTrackingLink] = useState(false);
  const [slipMethod, setSlipMethod] = useState<"KPAY" | "WAVEPAY" | null>(null);
  const [transactionRef, setTransactionRef] = useState("");
  const [senderName, setSenderName] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [slipImageUrl, setSlipImageUrl] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [uploadingSlip, setUploadingSlip] = useState(false);
  const [submittingSlip, setSubmittingSlip] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const prefilledRejectedKeyRef = useRef<string | null>(null);

  const orderQuery = useQuery({
    queryKey: ["public-order", orderIdOrNumber, trackingToken ?? ""],
    queryFn: () => fetchOrder(orderIdOrNumber, trackingToken),
    refetchInterval: (query) => {
      const order = query.state.data?.data;
      if (!order) return false;
      if (order.status === "PAID" || order.status === "PROCESSING") return 5000;
      if (order.paymentSubmission?.status === "PENDING_REVIEW") return 5000;
      return false;
    },
  });

  const paymentMethodsQuery = useQuery({
    queryKey: ["payment-methods"],
    queryFn: () => fetchPaymentMethods(),
  });

  const order = orderQuery.data?.data ?? null;
  const source = orderQuery.data?.source ?? "preview";
  const paymentAccounts = paymentMethodsQuery.data?.data ?? [];

  const availableMethodTabs: Array<"KPAY" | "WAVEPAY"> =
    paymentAccounts.length > 0 ? paymentAccounts.map((acc) => acc.method) : ["KPAY", "WAVEPAY"];

  const requestedMethod: "KPAY" | "WAVEPAY" =
    slipMethod ?? (order?.paymentMethod === "WAVEPAY" ? "WAVEPAY" : "KPAY");
  const activeSlipMethod: "KPAY" | "WAVEPAY" = availableMethodTabs.includes(requestedMethod)
    ? requestedMethod
    : (availableMethodTabs[0] ?? "KPAY");

  const activeReceiver =
    paymentAccounts.find((acc) => acc.method === activeSlipMethod) ?? paymentAccounts[0];

  useEffect(() => {
    const sub = order?.paymentSubmission;
    if (!sub || sub.status !== "REJECTED") return;
    const key = `${sub.id}:${sub.updatedAt}`;
    if (prefilledRejectedKeyRef.current === key) return;
    prefilledRejectedKeyRef.current = key;
    setSlipMethod(sub.paymentMethod);
    setTransactionRef((prev) => prev || sub.transactionRef);
    setSenderName((prev) => prev || sub.senderName);
    setSenderPhone((prev) => prev || sub.senderPhone || "");
    setNote((prev) => prev || sub.note || "");
    setSlipImageUrl(null);
    setFormSuccess(null);
  }, [order?.paymentSubmission]);

  const handleCopyNumber = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAccount(text);
      setTimeout(() => setCopiedAccount(null), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleCopyTrackingLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedTrackingLink(true);
      setTimeout(() => setCopiedTrackingLink(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSlipFile = async (file: File) => {
    if (!order) return;
    setFormError(null);
    setUploadingSlip(true);
    try {
      const result = await uploadOrderSlipImage(order.orderNumber, file, trackingToken);
      setSlipImageUrl(result.data.url);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Failed to upload payment slip image.");
    } finally {
      setUploadingSlip(false);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void handleSlipFile(file);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleSlipFile(file);
    }
  };

  const handleSubmitSlip = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order) return;
    setFormError(null);
    setFormSuccess(null);

    if (!transactionRef.trim() || !senderName.trim()) {
      setFormError("Please enter the transaction reference ID and sender name.");
      return;
    }

    if (!slipImageUrl) {
      setFormError("Please upload your KPay / WavePay screenshot before submitting.");
      return;
    }

    setSubmittingSlip(true);
    try {
      const updated = await submitOrderPaymentSlip(
        order.orderNumber,
        {
          paymentMethod: activeSlipMethod,
          transactionRef: transactionRef.trim(),
          senderName: senderName.trim(),
          senderPhone: senderPhone.trim() ? senderPhone.trim() : undefined,
          amountMinor: order.totalPrice.amountMinor,
          slipImageUrl,
          note: note.trim() ? note.trim() : undefined,
        },
        trackingToken,
      );

      queryClient.setQueryData(["public-order", orderIdOrNumber, trackingToken ?? ""], updated);
      setFormSuccess("Payment slip submitted! Our team is verifying your transfer.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Failed to submit payment slip.");
    } finally {
      setSubmittingSlip(false);
    }
  };

  const needsSlipSubmission =
    order !== null &&
    order.status === "PENDING_PAYMENT" &&
    order.paymentMethod !== "WALLET" &&
    (!order.paymentSubmission || order.paymentSubmission.status === "REJECTED");

  const currentStepIdx = order ? resolveStepIndex(order) : 0;

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 pt-6 pb-20 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 rounded-xl px-2 py-1 text-sm font-semibold"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Storefront
          </Link>

          <div className="flex items-center gap-2">
            {source === "preview" && order && (
              <span className="border-border bg-secondary text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium">
                <span className="bg-coral size-1.5 rounded-full" aria-hidden="true" />
                Preview Mode
              </span>
            )}
            <Button
              id="order-copy-link-btn"
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyTrackingLink()}
            >
              {copiedTrackingLink ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copiedTrackingLink ? "Link Copied" : "Copy Link"}
            </Button>
            <Button
              id="order-refresh-btn"
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void orderQuery.refetch()}
            >
              <RefreshCw className={cn("size-3.5", orderQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>
          </div>
        </div>

        {orderQuery.isPending ? (
          <div className="space-y-4">
            <Skeleton className="h-36 w-full rounded-2xl" />
            <Skeleton className="h-72 w-full rounded-2xl" />
          </div>
        ) : orderQuery.isError ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-destructive flex items-center gap-2">
                <AlertCircle className="size-5" />
                Unable to access order
              </CardTitle>
              <CardDescription>
                {orderQuery.error instanceof Error
                  ? orderQuery.error.message
                  : "Check your tracking link and try again."}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : !order ? (
          <Card>
            <CardHeader>
              <CardTitle>Order not found</CardTitle>
              <CardDescription>
                We could not locate order <span className="font-mono">{orderIdOrNumber}</span>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/">Return to Storefront</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Order Header & Progress Stepper */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-muted-foreground font-mono text-xs font-semibold uppercase">
                        Order Tracking
                      </span>
                      <Badge
                        variant={
                          order.status === "COMPLETED"
                            ? "secondary"
                            : order.status === "FAILED" || order.status === "CANCELLED"
                              ? "destructive"
                              : "outline"
                        }
                        className={cn(
                          "font-mono text-[11px]",
                          order.status === "COMPLETED" && "bg-instant-soft text-instant-foreground",
                        )}
                      >
                        {order.status}
                      </Badge>
                    </div>
                    <h1 className="text-foreground font-mono text-xl font-extrabold tracking-tight sm:text-2xl">
                      {order.orderNumber}
                    </h1>
                    <p className="text-muted-foreground text-sm">
                      {order.productName} · {order.offerName} (x{order.quantity})
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="text-muted-foreground block text-xs font-medium">Total</span>
                    <span className="text-primary font-mono text-2xl font-extrabold tabular-nums">
                      {formatMoney(order.totalPrice)}
                    </span>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {PROGRESS_STEPS.map((step, index) => {
                    const isCompleted =
                      order.status === "COMPLETED" ? true : index < currentStepIdx;
                    const isCurrent = order.status !== "COMPLETED" && index === currentStepIdx;
                    return (
                      <div
                        key={step.key}
                        className={cn(
                          "rounded-xl border p-3 transition-colors",
                          isCompleted
                            ? "border-instant/35 bg-instant-soft text-instant-foreground"
                            : isCurrent
                              ? "border-primary/45 bg-accent text-accent-foreground"
                              : "border-border bg-secondary/60 text-muted-foreground",
                        )}
                      >
                        <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold">
                          <span>0{index + 1}</span>
                          {isCompleted && <Check className="size-3.5" />}
                          {isCurrent && <Clock className="size-3.5" />}
                        </div>
                        <p className="mt-1 text-xs font-bold">{step.label}</p>
                      </div>
                    );
                  })}
                </div>

                {order.status === "REFUNDED" && (
                  <div className="border-coral/35 bg-coral-soft text-coral-foreground flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs font-semibold">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>
                      Top-up delivery could not be completed. Your wallet balance has been
                      automatically refunded ({formatMoney(order.totalPrice)}).
                    </span>
                  </div>
                )}

                {order.status === "FAILED" && (
                  <div className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs font-semibold">
                    <XCircle className="mt-0.5 size-4 shrink-0" />
                    <span>
                      {order.fulfillment?.failureReason ??
                        "Fulfillment encountered an error. Support can retry or assist with your order."}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-[1.25fr_0.95fr]">
              {/* Left: Payment Slip Upload OR Review/Delivery Status */}
              <div className="space-y-6">
                {needsSlipSubmission && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">
                        Transfer via KPay / WavePay & Upload Slip
                      </CardTitle>
                      <CardDescription>
                        Send the exact total ({formatMoney(order.totalPrice)}) to one of the
                        official accounts below, then submit your screenshot.
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-5">
                      {order.paymentSubmission?.status === "REJECTED" && (
                        <div
                          role="alert"
                          className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs font-semibold"
                        >
                          <XCircle className="mt-0.5 size-4 shrink-0" />
                          <div>
                            <p>Previous payment slip was rejected.</p>
                            {order.paymentSubmission.reviewNote && (
                              <p className="mt-0.5 font-normal">
                                Reason: {order.paymentSubmission.reviewNote}
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Receiver Account Selector */}
                      <div className="space-y-2">
                        <div className="border-border bg-secondary inline-flex rounded-full border p-0.5">
                          {availableMethodTabs.map((method) => (
                            <button
                              key={method}
                              id={`slip-method-tab-${method.toLowerCase()}`}
                              type="button"
                              onClick={() => setSlipMethod(method)}
                              className={cn(
                                "cursor-pointer rounded-full px-3.5 py-1 font-mono text-xs font-bold transition-colors",
                                activeSlipMethod === method
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {method === "KPAY" ? "KBZPay" : "WavePay"}
                            </button>
                          ))}
                        </div>

                        {activeReceiver && (
                          <div className="border-border bg-secondary/70 flex flex-col gap-3.5 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-3.5">
                              {activeReceiver.qrImageUrl && (
                                <a
                                  href={activeReceiver.qrImageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Open payment QR code"
                                  className="border-border bg-card relative size-20 shrink-0 overflow-hidden rounded-lg border"
                                >
                                  <Image
                                    src={activeReceiver.qrImageUrl}
                                    alt={`${activeReceiver.method} payment QR code`}
                                    fill
                                    unoptimized
                                    className="object-contain p-1"
                                  />
                                </a>
                              )}
                              <div>
                                <span className="text-muted-foreground block text-[11px] font-semibold uppercase">
                                  {activeReceiver.method === "KPAY"
                                    ? "KBZPay Receiver"
                                    : "WavePay Receiver"}
                                </span>
                                <p className="text-foreground text-sm font-bold">
                                  {activeReceiver.accountName}
                                </p>
                                <p className="text-primary font-mono text-base font-extrabold">
                                  {activeReceiver.accountNumber}
                                </p>
                                {activeReceiver.note && (
                                  <p className="text-muted-foreground mt-0.5 text-[11px]">
                                    {activeReceiver.note}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <Button
                                id="copy-receiver-number-btn"
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handleCopyNumber(activeReceiver.accountNumber)}
                              >
                                {copiedAccount === activeReceiver.accountNumber ? (
                                  <>
                                    <Check className="size-3.5" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="size-3.5" />
                                    Copy Number
                                  </>
                                )}
                              </Button>

                              <Button
                                id="copy-transfer-amount-btn"
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleCopyNumber(String(order.totalPrice.amountMinor))
                                }
                              >
                                {copiedAccount === String(order.totalPrice.amountMinor) ? (
                                  <>
                                    <Check className="size-3.5" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="size-3.5" />
                                    Copy Amount
                                  </>
                                )}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>

                      <form onSubmit={(e) => void handleSubmitSlip(e)} className="space-y-4">
                        {formError && (
                          <div
                            role="alert"
                            className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold"
                          >
                            <AlertCircle className="mt-0.5 size-4 shrink-0" />
                            <span>{formError}</span>
                          </div>
                        )}

                        {formSuccess && (
                          <div
                            role="status"
                            className="border-instant/30 bg-instant-soft text-instant-foreground flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold"
                          >
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                            <span>{formSuccess}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <label
                              htmlFor="slip-tx-ref"
                              className="text-foreground block text-xs font-semibold"
                            >
                              Transaction Reference ID *
                            </label>
                            <Input
                              id="slip-tx-ref"
                              value={transactionRef}
                              onChange={(e) => setTransactionRef(e.target.value)}
                              placeholder="e.g. 010023489512"
                              className="font-mono"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="slip-sender-name"
                              className="text-foreground block text-xs font-semibold"
                            >
                              Sender Account Name *
                            </label>
                            <Input
                              id="slip-sender-name"
                              value={senderName}
                              onChange={(e) => setSenderName(e.target.value)}
                              placeholder="Account holder name"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="slip-sender-phone"
                              className="text-foreground block text-xs font-semibold"
                            >
                              Sender Phone (Optional)
                            </label>
                            <Input
                              id="slip-sender-phone"
                              value={senderPhone}
                              onChange={(e) => setSenderPhone(e.target.value)}
                              placeholder="09-XXX-XXX-XXX"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="slip-note"
                              className="text-foreground block text-xs font-semibold"
                            >
                              Note (Optional)
                            </label>
                            <Input
                              id="slip-note"
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                              placeholder="Transfer note"
                            />
                          </div>
                        </div>

                        {/* Slip Screenshot Uploader */}
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOver(true);
                          }}
                          onDragLeave={() => setDragOver(false)}
                          onDrop={handleDrop}
                          className={cn(
                            "border-border bg-secondary/40 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-5 text-center transition-colors",
                            dragOver && "border-primary bg-accent/50",
                          )}
                        >
                          <input
                            ref={fileInputRef}
                            id="slip-file-input"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/avif"
                            onChange={handleFileChange}
                            className="sr-only"
                          />

                          {slipImageUrl ? (
                            <div className="relative h-44 w-44 overflow-hidden rounded-xl border">
                              <Image
                                src={slipImageUrl}
                                alt="Uploaded payment slip preview"
                                fill
                                unoptimized
                                className="object-contain"
                              />
                            </div>
                          ) : (
                            <ImagePlus
                              className="text-muted-foreground size-8"
                              aria-hidden="true"
                            />
                          )}

                          <div className="space-y-1.5">
                            <p className="text-muted-foreground text-xs">
                              {slipImageUrl
                                ? "Receipt screenshot attached"
                                : "Drop payment receipt here or browse (PNG, JPEG, WebP, AVIF · max 5 MB)"}
                            </p>
                            <Button
                              id="slip-upload-btn"
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={uploadingSlip}
                              onClick={() => fileInputRef.current?.click()}
                            >
                              {uploadingSlip ? (
                                <Upload className="size-3.5 animate-pulse" />
                              ) : (
                                <ImagePlus className="size-3.5" />
                              )}
                              {uploadingSlip
                                ? "Uploading Screenshot..."
                                : slipImageUrl
                                  ? "Replace Screenshot"
                                  : "Choose Receipt Image"}
                            </Button>
                          </div>
                        </div>

                        <Button
                          id="slip-submit-btn"
                          type="submit"
                          size="lg"
                          disabled={submittingSlip || uploadingSlip}
                          className="w-full"
                        >
                          <ShieldCheck className="size-4" />
                          {submittingSlip ? "Submitting Proof..." : "Submit Payment Proof"}
                        </Button>
                      </form>
                    </CardContent>
                  </Card>
                )}

                {order.paymentSubmission?.status === "PENDING_REVIEW" && (
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-lg">Payment Proof Under Review</CardTitle>
                        <Badge className="bg-coral-soft text-coral-foreground border-transparent font-mono text-[11px]">
                          PENDING_REVIEW
                        </Badge>
                      </div>
                      <CardDescription>
                        Our operations team is verifying your transfer. Delivery starts
                        automatically right after approval.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <div className="border-border bg-muted relative h-32 w-32 shrink-0 overflow-hidden rounded-xl border">
                        <Image
                          src={order.paymentSubmission.slipImageUrl}
                          alt="Submitted payment receipt"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <p>
                          <span className="text-muted-foreground">Method:</span>{" "}
                          <span className="font-mono font-bold">
                            {order.paymentSubmission.paymentMethod}
                          </span>
                        </p>
                        <p>
                          <span className="text-muted-foreground">Reference:</span>{" "}
                          <span className="font-mono font-bold">
                            {order.paymentSubmission.transactionRef}
                          </span>
                        </p>
                        <p>
                          <span className="text-muted-foreground">Sender:</span>{" "}
                          <span className="font-semibold">
                            {order.paymentSubmission.senderName}
                          </span>
                        </p>
                        <p>
                          <span className="text-muted-foreground">Amount:</span>{" "}
                          <span className="font-mono font-bold">
                            {formatMoney(order.paymentSubmission.amount)}
                          </span>
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {(order.status === "PAID" || order.status === "PROCESSING") && (
                  <Card id="order-fulfillment-progress-card">
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <CardTitle className="flex items-center gap-2 text-lg">
                          <RefreshCw className="text-primary size-5 animate-spin" />
                          Payment Verified — Delivering Top-Up
                        </CardTitle>
                        <Badge className="bg-accent text-accent-foreground border-transparent font-mono text-[11px]">
                          {order.fulfillment?.status ?? "QUEUED"}
                        </Badge>
                      </div>
                      <CardDescription>
                        Your transfer has been approved. Our automated fulfillment worker is
                        delivering your package to the target game account now.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      <div className="border-border bg-secondary/60 space-y-2 rounded-xl border p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Order Status</span>
                          <span className="font-mono font-bold">{order.status}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Fulfillment Stage</span>
                          <span className="font-mono font-bold">
                            {order.fulfillment?.status === "SUBMITTED"
                              ? "Submitted to Supplier · Confirming"
                              : "Queued for Immediate Delivery"}
                          </span>
                        </div>
                        {order.fulfillment?.submittedAt && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">Dispatched At</span>
                            <span className="font-mono">
                              {new Date(order.fulfillment.submittedAt).toLocaleTimeString()}
                            </span>
                          </div>
                        )}
                      </div>
                      <p className="text-muted-foreground text-[11px]">
                        This page refreshes automatically every 5 seconds until delivery completes.
                      </p>
                    </CardContent>
                  </Card>
                )}

                {order.status === "COMPLETED" && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-instant-foreground flex items-center gap-2 text-lg">
                        <CheckCircle2 className="size-5" />
                        Top-Up Delivered Successfully
                      </CardTitle>
                      <CardDescription>
                        Your digital product has been fulfilled to the target account below.
                      </CardDescription>
                    </CardHeader>
                    {order.fulfillment?.deliveredPayload && (
                      <CardContent>
                        <div className="border-border bg-secondary/70 space-y-2 rounded-xl border p-3.5 font-mono text-xs">
                          {Object.entries(order.fulfillment.deliveredPayload).map(([k, v]) => (
                            <div key={k} className="flex items-start justify-between gap-2">
                              <span className="text-muted-foreground uppercase">{k}</span>
                              <span className="text-foreground text-right font-semibold">
                                {typeof v === "string" ? v : JSON.stringify(v)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    )}
                  </Card>
                )}
              </div>

              {/* Right: Account & Order Snapshot */}
              <Card className="h-fit">
                <CardHeader>
                  <CardTitle className="text-base">Order Snapshot</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground text-xs">Game / Service</span>
                    <span className="font-semibold">{order.productName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground text-xs">Package</span>
                    <span className="font-semibold">{order.offerName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground text-xs">Payment Method</span>
                    <span className="font-mono text-xs font-bold">{order.paymentMethod}</span>
                  </div>

                  <div className="border-border space-y-2 border-t pt-3">
                    <span className="text-muted-foreground block text-[11px] font-semibold uppercase">
                      Target Account
                    </span>
                    {Object.entries(order.targetAccount).map(([key, value]) => (
                      <div key={key} className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground text-xs">{key}</span>
                        <span className="font-mono text-xs font-bold">{value}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
