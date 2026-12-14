"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@orinth/ui";
import { DataTable } from "./data-table";

interface WorkspaceModule {
  name: string;
  role: string;
  stack: string;
  status: "Ready";
}

const modules: WorkspaceModule[] = [
  {
    name: "apps/web",
    role: "Storefront & Telegram Mini App",
    stack: "Next.js 16 + React 19 + Tailwind 4",
    status: "Ready",
  },
  {
    name: "apps/admin",
    role: "Admin Operations Dashboard",
    stack: "Next.js 16 + TanStack Table + Query",
    status: "Ready",
  },
  {
    name: "apps/api",
    role: "REST API, Auth & Webhooks",
    stack: "Hono + Better Auth + Drizzle",
    status: "Ready",
  },
  {
    name: "apps/bot",
    role: "Telegram Bot & Mini App Launcher",
    stack: "grammY + TypeScript",
    status: "Ready",
  },
  {
    name: "apps/worker",
    role: "Async Fulfillment & Notifications",
    stack: "Redis + BullMQ",
    status: "Ready",
  },
];

const columns: ColumnDef<WorkspaceModule>[] = [
  {
    accessorKey: "name",
    header: "Workspace",
    cell: ({ row }) => <span className="font-mono text-xs font-medium">{row.original.name}</span>,
  },
  {
    accessorKey: "role",
    header: "Responsibility",
  },
  {
    accessorKey: "stack",
    header: "Stack",
    cell: ({ row }) => <span className="text-muted-foreground">{row.original.stack}</span>,
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => <Badge variant="secondary">{row.original.status}</Badge>,
  },
];

export function ModulesOverview() {
  return <DataTable columns={columns} data={modules} />;
}
