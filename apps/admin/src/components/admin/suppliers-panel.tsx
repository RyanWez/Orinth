"use client";

import { useCallback, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Activity, Coins, Gauge, RefreshCw, Server, Sparkles } from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  useToast,
  cn,
} from "@orinth/ui";
import type { SupplierSyncRunDto, SyncScope } from "@orinth/types";
import { DataTable } from "@/components/data-table";
import { formatRateScaled4, formatUsd4 } from "@/lib/pricing-preview";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";

function formatShortDate(iso: string | null): string {
  if (!iso) return "Never";
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function MeterBar({
  label,
  remaining,
  limit,
}: {
  label: string;
  remaining: number | null;
  limit: number | null;
}) {
  const safeLimit = limit && limit > 0 ? limit : 1;
  const safeRemaining = remaining !== null ? Math.max(0, Math.min(remaining, safeLimit)) : 0;
  const pct = limit ? Math.round((safeRemaining / safeLimit) * 100) : 0;
  const isLow = limit ? pct <= 15 : false;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground font-medium">{label}</span>
        <span className="text-foreground font-mono font-semibold tabular-nums">
          {remaining !== null && limit !== null
            ? `${remaining.toLocaleString()} / ${limit.toLocaleString()}`
            : "Unlimited"}
        </span>
      </div>
      <div className="bg-secondary h-2 w-full overflow-hidden rounded-full">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            limit === null ? "bg-instant w-full" : isLow ? "bg-destructive" : "bg-primary",
          )}
          style={{ width: `${limit === null ? 100 : pct}%` }}
        />
      </div>
    </div>
  );
}

export function SuppliersPanel() {
  const toast = useToast();
  const {
    suppliers,
    syncRuns,
    products,
    exchangeRates,
    selectedSyncSupplierCode,
    setSelectedSyncSupplierCode,
    refreshWorkspace,
    syncSupplier,
  } = useAdminWorkspace();

  const [busyAction, setBusyAction] = useState<string | null>(null);

  const publishedCount = useMemo(
    () => products.filter((product) => product.isPublished && product.supplierActive).length,
    [products],
  );

  const totalOffersCount = useMemo(
    () => products.reduce((sum, product) => sum + (product.offers?.length ?? 0), 0),
    [products],
  );

  const mmkRate = useMemo(
    () => exchangeRates.find((rate) => rate.quoteCurrency === "MMK"),
    [exchangeRates],
  );

  const getSyncRunRowId = useCallback((row: SupplierSyncRunDto) => row.id, []);

  const handleHealthCheck = async () => {
    setBusyAction("health");
    try {
      await refreshWorkspace(true);
      toast.success("Live supplier health and balances refreshed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to check supplier health.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSync = async (supplierCode: string, scope: SyncScope) => {
    const actionKey = `${supplierCode}:${scope}`;
    setBusyAction(actionKey);
    setSelectedSyncSupplierCode(supplierCode);
    try {
      const run = await syncSupplier(supplierCode, {
        scope,
        autoPublishNew: false,
      });
      toast.success(
        `${supplierCode} (${scope}) completed: ${run.productsUpserted} products, ${run.offersUpserted} offers upserted.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Sync failed for ${supplierCode}.`);
    } finally {
      setBusyAction(null);
    }
  };

  const syncRunColumns = useMemo<ColumnDef<SupplierSyncRunDto>[]>(
    () => [
      {
        accessorKey: "scope",
        header: "Scope",
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <span className="font-mono text-xs font-semibold">{row.original.scope}</span>
            {row.original.targetCategoryId && (
              <p className="text-muted-foreground font-mono text-[11px]">
                {row.original.targetCategoryId}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const status = row.original.status;
          return (
            <Badge
              variant={
                status === "COMPLETED"
                  ? "secondary"
                  : status === "FAILED"
                    ? "destructive"
                    : "outline"
              }
              className={cn(
                "font-mono text-[11px]",
                status === "COMPLETED" && "bg-instant-soft text-instant-foreground",
              )}
            >
              {status}
            </Badge>
          );
        },
      },
      {
        accessorKey: "productsUpserted",
        header: "Products / Offers",
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {row.original.productsUpserted} / {row.original.offersUpserted}
            {row.original.offersDeactivated > 0 ? ` (-${row.original.offersDeactivated})` : ""}
          </span>
        ),
      },
      {
        accessorKey: "triggeredBy",
        header: "Source",
        cell: ({ row }) => (
          <span className="text-muted-foreground font-mono text-xs">
            {row.original.triggeredBy}
          </span>
        ),
      },
      {
        accessorKey: "startedAt",
        header: "Started",
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <span className="text-muted-foreground text-xs">
              {formatShortDate(row.original.startedAt)}
            </span>
            {row.original.errorMessage && (
              <p className="text-destructive max-w-xs truncate text-[11px]">
                {row.original.errorMessage}
              </p>
            )}
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="hover:border-primary/35 transition-colors">
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-muted-foreground text-xs font-semibold uppercase">
                Active Suppliers
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {suppliers.filter((s) => s.isEnabled).length}
              </p>
            </div>
            <span className="bg-accent text-accent-foreground flex size-10 items-center justify-center rounded-xl">
              <Server className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/35 transition-colors">
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-muted-foreground text-xs font-semibold uppercase">
                Published Games
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {publishedCount}{" "}
                <span className="text-muted-foreground text-sm font-semibold">
                  / {products.length}
                </span>
              </p>
            </div>
            <span className="bg-instant-soft text-instant-foreground flex size-10 items-center justify-center rounded-xl">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/35 transition-colors">
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-muted-foreground text-xs font-semibold uppercase">Total Offers</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {totalOffersCount}
              </p>
            </div>
            <span className="bg-secondary text-foreground flex size-10 items-center justify-center rounded-xl">
              <Coins className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/35 transition-colors">
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-muted-foreground text-xs font-semibold uppercase">USD → MMK</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {mmkRate ? formatRateScaled4(mmkRate.rateScaled4) : "Unset"}
              </p>
            </div>
            <span className="bg-coral-soft text-coral-foreground flex size-10 items-center justify-center rounded-xl">
              <Gauge className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
      </section>

      {/* Supplier Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Supplier Integrations & Quotas</h2>
            <p className="text-muted-foreground text-xs">
              Monitor live API health, balance, rate limits, and trigger safe catalog syncs.
            </p>
          </div>
          <Button
            id="check-live-health-btn"
            type="button"
            variant="outline"
            size="sm"
            disabled={busyAction !== null}
            onClick={() => void handleHealthCheck()}
          >
            <Activity className={cn("size-3.5", busyAction === "health" && "animate-pulse")} />
            Check Live Health
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {suppliers.map((sup) => {
            const isHealthy = sup.healthStatus === "HEALTHY";
            const brandsBusy = busyAction === `${sup.code}:BRANDS`;
            const publishedBusy = busyAction === `${sup.code}:PUBLISHED_OFFERS`;

            return (
              <Card
                key={sup.code}
                className="hover:border-primary/35 flex flex-col justify-between transition-colors"
              >
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-lg">{sup.name}</CardTitle>
                        <Badge variant="outline" className="font-mono text-[10px] uppercase">
                          {sup.code}
                        </Badge>
                      </div>
                      <CardDescription className="mt-1">
                        {sup.liveHealth?.message ??
                          `Default margin ${(sup.defaultMarginBps / 100).toFixed(2)}% · Last synced ${formatShortDate(sup.lastSyncedAt)}`}
                      </CardDescription>
                    </div>

                    <Badge
                      variant={isHealthy ? "secondary" : "destructive"}
                      className={cn(
                        "font-mono text-[11px]",
                        isHealthy && "bg-instant-soft text-instant-foreground",
                      )}
                    >
                      {sup.healthStatus}
                      {sup.liveHealth ? ` · ${sup.liveHealth.latencyMs}ms` : ""}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5">
                  <div className="bg-secondary/70 border-border grid grid-cols-2 gap-3 rounded-xl border p-3">
                    <div>
                      <span className="text-muted-foreground block text-[11px] font-semibold uppercase">
                        Account Balance
                      </span>
                      <span className="text-foreground mt-0.5 block font-mono text-base font-extrabold tabular-nums">
                        {sup.balanceUsd4 !== undefined ? formatUsd4(sup.balanceUsd4) : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[11px] font-semibold uppercase">
                        Default Margin
                      </span>
                      <span className="text-foreground mt-0.5 block font-mono text-base font-extrabold tabular-nums">
                        {(sup.defaultMarginBps / 100).toFixed(2)}%
                      </span>
                    </div>
                  </div>

                  {sup.rateLimit ? (
                    <div className="space-y-3">
                      <MeterBar
                        label="Per-Minute Rate Limit (30/min)"
                        remaining={sup.rateLimit.remainingMinute}
                        limit={sup.rateLimit.limitMinute}
                      />
                      <MeterBar
                        label="Daily API Quota (5,000/day)"
                        remaining={sup.rateLimit.remainingDay}
                        limit={sup.rateLimit.limitDay}
                      />
                    </div>
                  ) : (
                    <p className="text-muted-foreground border-border rounded-xl border border-dashed px-3 py-2.5 text-xs">
                      Local deterministic adapter — no external API rate-limit ceiling.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      id={`sync-brands-${sup.code}`}
                      type="button"
                      size="sm"
                      disabled={busyAction !== null}
                      onClick={() => void handleSync(sup.code, "BRANDS")}
                    >
                      <RefreshCw className={cn("size-3.5", brandsBusy && "animate-spin")} />
                      {brandsBusy ? "Syncing Brands..." : "Sync Brands"}
                    </Button>
                    <Button
                      id={`sync-published-${sup.code}`}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyAction !== null}
                      onClick={() => void handleSync(sup.code, "PUBLISHED_OFFERS")}
                    >
                      <RefreshCw className={cn("size-3.5", publishedBusy && "animate-spin")} />
                      {publishedBusy ? "Refreshing Offers..." : "Refresh Published Offers"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Sync Runs Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Recent Sync Runs</h2>
            <p className="text-muted-foreground text-xs">
              Audit trail of manual and scheduled supplier synchronization jobs.
            </p>
          </div>
          <LayoutGroup id="sync-runs-supplier-filter">
            <div className="border-border bg-secondary inline-flex rounded-full border p-0.5">
              {suppliers.map((sup) => {
                const active = selectedSyncSupplierCode === sup.code;
                return (
                  <button
                    key={sup.code}
                    id={`sync-runs-tab-${sup.code}`}
                    type="button"
                    onClick={() => setSelectedSyncSupplierCode(sup.code)}
                    className={cn(
                      "relative cursor-pointer rounded-full px-3 py-1 font-mono text-xs font-semibold transition-colors",
                      active
                        ? "text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="sync-runs-supplier-pill"
                        transition={{ type: "spring", stiffness: 360, damping: 32, mass: 0.8 }}
                        className="bg-primary absolute inset-0 rounded-full shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{sup.code}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        </div>

        <DataTable
          columns={syncRunColumns}
          data={syncRuns}
          getRowId={getSyncRunRowId}
          emptyMessage={`No sync runs recorded yet for "${selectedSyncSupplierCode}".`}
        />
      </section>
    </div>
  );
}
