"use client";

import { useCallback, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { CheckCircle2, Clock, Eye, QrCode, Search, ShoppingBag, Wallet } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  cn,
} from "@orinth/ui";
import type { AdminOrderDto, OrderStatus, PaymentMethod } from "@orinth/types";
import { DataTable } from "@/components/data-table";
import { formatMoney, formatUsd4 } from "@/lib/pricing-preview";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";
import { OrderReviewDialog } from "./order-review-dialog";
import { PaymentAccountsDialog } from "./payment-accounts-dialog";

export function OrdersPanel() {
  const { orders, pendingSlipCount } = useAdminWorkspace();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OrderStatus>("ALL");
  const [methodFilter, setMethodFilter] = useState<"ALL" | PaymentMethod>("ALL");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [paymentAccountsOpen, setPaymentAccountsOpen] = useState(false);

  const processingCount = useMemo(
    () => orders.filter((o) => o.status === "PAID" || o.status === "PROCESSING").length,
    [orders],
  );
  const completedCount = useMemo(
    () => orders.filter((o) => o.status === "COMPLETED").length,
    [orders],
  );
  const totalMmkRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status === "COMPLETED" && o.totalPrice.currency === "MMK")
        .reduce((sum, o) => sum + o.totalPrice.amountMinor, 0),
    [orders],
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "ALL" && order.status !== statusFilter) return false;
      if (methodFilter !== "ALL" && order.paymentMethod !== methodFilter) return false;
      if (q) {
        const hay =
          `${order.orderNumber} ${order.productName} ${order.offerName} ${order.paymentSubmission?.transactionRef ?? ""} ${order.paymentSubmission?.senderName ?? ""} ${Object.values(order.targetAccount).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [methodFilter, orders, searchQuery, statusFilter]);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const getOrderRowId = useCallback((row: AdminOrderDto) => row.id, []);

  const columns = useMemo<ColumnDef<AdminOrderDto>[]>(
    () => [
      {
        accessorKey: "orderNumber",
        header: "Order",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5">
              <p className="font-mono text-xs font-bold">{item.orderNumber}</p>
              <p className="text-muted-foreground font-mono text-[11px]">{item.channel}</p>
            </div>
          );
        },
      },
      {
        accessorKey: "productName",
        header: "Game & Account",
        cell: ({ row }) => {
          const item = row.original;
          const accountSummary = Object.entries(item.targetAccount)
            .map(([k, v]) => `${k}: ${v}`)
            .join(" · ");
          return (
            <div className="space-y-0.5">
              <p className="text-foreground text-xs font-bold">
                {item.productName} · {item.offerName}
              </p>
              <p className="text-muted-foreground font-mono text-[11px]">{accountSummary}</p>
            </div>
          );
        },
      },
      {
        id: "payment",
        header: "Payment & Slip",
        cell: ({ row }) => {
          const item = row.original;
          const sub = item.paymentSubmission;
          return (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="font-mono text-[10px]">
                  {item.paymentMethod}
                </Badge>
                {sub && (
                  <Badge
                    variant={sub.status === "REJECTED" ? "destructive" : "secondary"}
                    className={cn(
                      "font-mono text-[10px]",
                      sub.status === "PENDING_REVIEW" && "bg-coral-soft text-coral-foreground",
                      sub.status === "APPROVED" && "bg-instant-soft text-instant-foreground",
                    )}
                  >
                    {sub.status}
                  </Badge>
                )}
              </div>
              {sub && (
                <p className="text-muted-foreground font-mono text-[11px]">{sub.transactionRef}</p>
              )}
            </div>
          );
        },
      },
      {
        id: "amounts",
        header: "Total / Cost",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5">
              <span className="text-foreground block font-mono text-xs font-bold tabular-nums">
                {formatMoney(item.totalPrice)}
              </span>
              <span className="text-muted-foreground block font-mono text-[11px] tabular-nums">
                Cost {formatUsd4(item.supplierUnitCostUsd4)}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Order / Fulfillment",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-1">
              <Badge
                variant={
                  item.status === "COMPLETED"
                    ? "secondary"
                    : item.status === "FAILED" || item.status === "CANCELLED"
                      ? "destructive"
                      : "outline"
                }
                className={cn(
                  "font-mono text-[10px]",
                  item.status === "COMPLETED" && "bg-instant-soft text-instant-foreground",
                )}
              >
                {item.status}
              </Badge>
              {item.fulfillment?.supplierOrderId && (
                <p className="text-muted-foreground font-mono text-[11px]">
                  #{item.fulfillment.supplierOrderId}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "Review",
        cell: ({ row }) => {
          const item = row.original;
          const isPendingReview = item.paymentSubmission?.status === "PENDING_REVIEW";
          return (
            <Button
              id={`inspect-order-${item.orderNumber}`}
              type="button"
              size="sm"
              variant={isPendingReview ? "default" : "outline"}
              onClick={() => setSelectedOrderId(item.id)}
            >
              <Eye className="size-3.5" />
              {isPendingReview ? "Review Slip" : "Inspect"}
            </Button>
          );
        },
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-muted-foreground text-xs font-semibold uppercase">
                Pending Slip Reviews
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {pendingSlipCount}
              </p>
            </div>
            <span className="bg-coral-soft text-coral-foreground flex size-10 items-center justify-center rounded-xl">
              <Clock className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-muted-foreground text-xs font-semibold uppercase">Processing</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {processingCount}
              </p>
            </div>
            <span className="bg-accent text-accent-foreground flex size-10 items-center justify-center rounded-xl">
              <ShoppingBag className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-muted-foreground text-xs font-semibold uppercase">Completed</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {completedCount}
              </p>
            </div>
            <span className="bg-instant-soft text-instant-foreground flex size-10 items-center justify-center rounded-xl">
              <CheckCircle2 className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-muted-foreground text-xs font-semibold uppercase">Completed MMK</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {totalMmkRevenue.toLocaleString()} MMK
              </p>
            </div>
            <span className="bg-secondary text-foreground flex size-10 items-center justify-center rounded-xl">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
      </section>

      {/* Filter Toolbar */}
      <div className="border-border bg-card flex flex-col gap-3 rounded-xl border p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-sm">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            id="orders-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order #, player ID, sender, tx ref..."
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onValueChange={(value) => setStatusFilter(value as "ALL" | OrderStatus)}
          >
            <SelectTrigger
              id="orders-filter-status"
              aria-label="Filter by order status"
              className="w-40"
            >
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="PENDING_PAYMENT">Pending Payment</SelectItem>
              <SelectItem value="PAID">Paid</SelectItem>
              <SelectItem value="PROCESSING">Processing</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
              <SelectItem value="FAILED">Failed</SelectItem>
              <SelectItem value="REFUNDED">Refunded</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={methodFilter}
            onValueChange={(value) => setMethodFilter(value as "ALL" | PaymentMethod)}
          >
            <SelectTrigger
              id="orders-filter-method"
              aria-label="Filter by payment method"
              className="w-40"
            >
              <SelectValue placeholder="All Methods" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Methods</SelectItem>
              <SelectItem value="KPAY">KBZPay (KPay)</SelectItem>
              <SelectItem value="WAVEPAY">WavePay</SelectItem>
              <SelectItem value="WALLET">Orinth Wallet</SelectItem>
            </SelectContent>
          </Select>

          <Button
            id="open-payment-accounts-btn"
            type="button"
            variant="outline"
            onClick={() => setPaymentAccountsOpen(true)}
          >
            <QrCode className="size-4" />
            Payment Accounts
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredOrders}
        pageSize={50}
        getRowId={getOrderRowId}
        emptyMessage="No orders match your current filters."
      />

      <OrderReviewDialog order={selectedOrder} onClose={() => setSelectedOrderId(null)} />
      <PaymentAccountsDialog
        open={paymentAccountsOpen}
        onClose={() => setPaymentAccountsOpen(false)}
      />
    </div>
  );
}
