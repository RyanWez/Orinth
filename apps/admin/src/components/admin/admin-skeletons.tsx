"use client";

import { Card, CardContent, CardHeader, Skeleton } from "@orinth/ui";

function KpiGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index}>
          <CardContent className="flex items-center justify-between pt-6">
            <div className="space-y-2.5">
              <Skeleton className="h-3 w-24 rounded-md" />
              <Skeleton className="h-7 w-20 rounded-lg" />
            </div>
            <Skeleton className="size-10 rounded-xl" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="border-border bg-card overflow-hidden rounded-xl border shadow-xs">
      <div className="bg-muted/60 border-border flex h-10 items-center gap-6 border-b px-4">
        <Skeleton className="h-3 w-28 rounded-md" />
        <Skeleton className="h-3 w-24 rounded-md" />
        <Skeleton className="h-3 w-28 rounded-md" />
        <Skeleton className="ml-auto h-3 w-20 rounded-md" />
      </div>
      <div className="divide-border/70 divide-y">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-36 rounded-md" />
                <Skeleton className="h-3 w-24 rounded-md" />
              </div>
            </div>
            <Skeleton className="hidden h-5 w-24 rounded-md sm:block" />
            <Skeleton className="hidden h-6 w-20 rounded-full md:block" />
            <Skeleton className="h-8 w-24 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminRouteSkeleton({ pathname }: { pathname: string }) {
  const isCatalog = pathname.startsWith("/catalog");
  const isRates = pathname.startsWith("/rates");
  const isOrders = pathname.startsWith("/orders");

  return (
    <div aria-busy="true" aria-label="Loading workspace content" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64 rounded-lg" />
        <Skeleton className="h-4 w-full max-w-md rounded-md" />
      </div>

      {isCatalog && (
        <div className="space-y-5">
          <div className="border-border bg-card flex flex-col gap-3 rounded-xl border p-4 lg:flex-row lg:items-center lg:justify-between">
            <Skeleton className="h-9 w-full max-w-sm rounded-md" />
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-8 w-44 rounded-full" />
              <Skeleton className="h-9 w-36 rounded-md" />
              <Skeleton className="h-9 w-32 rounded-md" />
            </div>
          </div>
          <TableSkeleton rows={7} />
        </div>
      )}

      {isRates && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Card key={index}>
                <CardHeader>
                  <Skeleton className="h-5 w-28 rounded-md" />
                  <Skeleton className="mt-1 h-3.5 w-36 rounded-md" />
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Skeleton className="h-9 w-full rounded-md" />
                    <Skeleton className="h-9 w-full rounded-md" />
                  </div>
                  <div className="flex justify-between">
                    <Skeleton className="h-4 w-24 rounded-md" />
                    <Skeleton className="h-8 w-24 rounded-md" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-52 rounded-md" />
              <Skeleton className="mt-1 h-3.5 w-80 max-w-full rounded-md" />
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Skeleton className="h-9 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-md" />
            </CardContent>
          </Card>
        </div>
      )}

      {isOrders && (
        <div className="space-y-6">
          <KpiGridSkeleton />
          <div className="border-border bg-card flex flex-col gap-3 rounded-xl border p-4 lg:flex-row lg:items-center lg:justify-between">
            <Skeleton className="h-9 w-full max-w-sm rounded-md" />
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-9 w-36 rounded-md" />
              <Skeleton className="h-9 w-36 rounded-md" />
            </div>
          </div>
          <TableSkeleton rows={6} />
        </div>
      )}

      {!isCatalog && !isRates && !isOrders && (
        <div className="space-y-6">
          <KpiGridSkeleton />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {Array.from({ length: 2 }, (_, index) => (
              <Card key={index}>
                <CardHeader>
                  <div className="flex justify-between gap-2">
                    <div className="space-y-2">
                      <Skeleton className="h-5 w-36 rounded-md" />
                      <Skeleton className="h-3.5 w-52 rounded-md" />
                    </div>
                    <Skeleton className="h-6 w-24 rounded-full" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-12 w-full rounded-xl" />
                  <div className="flex gap-2">
                    <Skeleton className="h-8 w-28 rounded-md" />
                    <Skeleton className="h-8 w-40 rounded-md" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <TableSkeleton rows={4} />
        </div>
      )}
    </div>
  );
}
