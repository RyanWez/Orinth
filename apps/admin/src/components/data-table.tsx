"use client";

import { useState } from "react";
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button, cn } from "@orinth/ui";

export interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  emptyMessage?: string;
  pageSize?: number;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  emptyMessage = "No records found.",
  pageSize,
}: DataTableProps<TData, TValue>) {
  const [paginationState, setPaginationState] = useState<{
    page: number;
    trackedLength: number;
  }>({ page: 1, trackedLength: data.length });

  const currentPage = paginationState.trackedLength !== data.length ? 1 : paginationState.page;
  const totalPages =
    pageSize && data.length > 0 ? Math.max(1, Math.ceil(data.length / pageSize)) : 1;
  const safePage = Math.min(currentPage, totalPages);

  const visibleData =
    pageSize && data.length > pageSize
      ? data.slice((safePage - 1) * pageSize, safePage * pageSize)
      : data;

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: visibleData,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const startIndex = pageSize ? (safePage - 1) * pageSize + 1 : 1;
  const endIndex = pageSize ? Math.min(safePage * pageSize, data.length) : data.length;

  return (
    <div className="border-border bg-card @container overflow-hidden rounded-xl border shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] caption-bottom text-sm">
          <thead className="bg-muted/60 border-border border-b">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="text-muted-foreground h-10 px-4 text-left align-middle text-xs font-semibold tracking-wider uppercase"
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.length > 0 ? (
              table.getRowModel().rows.map((row, index) => (
                <tr
                  key={row.id}
                  className={cn(
                    "hover:bg-muted/35 border-border/70 border-b transition-colors last:border-0",
                    index >= 15 && "orinth-deferred-row",
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3 align-middle">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="text-muted-foreground h-24 text-center">
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pageSize && data.length > pageSize && (
        <div className="border-border bg-muted/25 flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs">
          <p className="text-muted-foreground font-medium tabular-nums">
            Showing{" "}
            <span className="text-foreground font-semibold">
              {startIndex}–{endIndex}
            </span>{" "}
            of <span className="text-foreground font-semibold">{data.length}</span> items
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() =>
                setPaginationState({
                  page: Math.max(1, safePage - 1),
                  trackedLength: data.length,
                })
              }
              className="h-8 px-2.5 text-xs"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Previous
            </Button>
            <span className="text-muted-foreground font-mono text-[11px] font-semibold tabular-nums">
              Page {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() =>
                setPaginationState({
                  page: Math.min(totalPages, safePage + 1),
                  trackedLength: data.length,
                })
              }
              className="h-8 px-2.5 text-xs"
            >
              Next
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
