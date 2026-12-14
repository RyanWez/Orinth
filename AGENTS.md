# AGENTS.md — Orinth Architecture & Engineering Rules

This document defines mandatory architecture, stack, boundary, and verification rules for every coding session in the **Orinth** monorepo (Gaming Top-Up & Premium Subscription Digital Products platform).

## 1. Locked Technology Stack

- **Language**: TypeScript everywhere with `strict: true` and `noUncheckedIndexedAccess: true` (defined in `tooling/typescript/base.json`). Never weaken compiler strictness or introduce `any` (`@typescript-eslint/no-explicit-any` is an error).
- **Monorepo**: `pnpm` workspaces + Turborepo (`turbo.json`).
- **Frontend (`apps/web`, `apps/admin`)**: Next.js 16 + React 19 + Tailwind CSS 4 + shadcn/ui (`packages/ui`) + Motion (`motion/react`) + Lucide (`lucide-react`) + TanStack Query + TanStack Table (admin).
- **API (`apps/api`)**: Hono + `@hono/node-server` + `@hono/zod-validator`.
- **Telegram Bot (`apps/bot`)**: grammY.
- **Database (`packages/db`)**: PostgreSQL + Drizzle ORM (`drizzle-orm/node-postgres` + `pg`).
- **Background Jobs (`apps/worker`)**: Redis (`ioredis`) + BullMQ.
- **Authentication (`packages/auth`)**: Better Auth with Drizzle PostgreSQL adapter.
- **Validation**: Zod across environment variables, API inputs, webhook payloads, and BullMQ job payloads.

## 2. Monorepo Structure & Ownership

```text
orinth/
  apps/
    web/        Storefront and Telegram Mini App (Next.js 16, port 3000)
    admin/      Admin dashboard (Next.js 16, port 3001)
    api/        Hono API, Better Auth endpoints, and webhooks (port 4000)
    bot/        Telegram bot (grammY)
    worker/     Background jobs (Redis + BullMQ)
  packages/
    ui/         Shared design system and shadcn/ui components
    core/       Business logic ONLY
    db/         Drizzle schema, PostgreSQL client, migrations
    suppliers/  External supplier adapters
    auth/       Better Auth server config and React client factory
    config/     Shared constants and Zod environment validation
    types/      Shared Zod schemas, domain enums, DTOs, job contracts
  tooling/
    typescript/ Shared tsconfig bases
    eslint/     Shared ESLint 9 flat configs
    tailwind/   Shared Tailwind CSS 4 theme & PostCSS config
```

## 3. Strict Dependency & Layer Boundaries

1. **`packages/core` is business logic only**:
   - Allowed internal dependencies: `@orinth/types`, `@orinth/db`, `@orinth/suppliers`.
   - **FORBIDDEN** in `packages/core`: `next`, `react`, `hono`, `grammy`, `bullmq`, `ioredis`, `@orinth/ui`, or direct HTTP server/UI code.
2. **Frontend apps (`apps/web`, `apps/admin`) must stay decoupled from backend internals**:
   - Allowed internal packages: `@orinth/ui`, `@orinth/auth/client`, `@orinth/config`, `@orinth/types`.
   - **FORBIDDEN** in browser/Next.js apps: `@orinth/db`, `@orinth/core`, `@orinth/suppliers`, `@orinth/auth/server`, `pg`, `ioredis`, `bullmq`.
3. **Never mix `@orinth/auth/server` and `@orinth/auth/client`**:
   - Server/API code imports `@orinth/auth/server`.
   - Web/Admin client code imports `@orinth/auth/client`.
4. **Supplier isolation in `packages/suppliers`**:
   - Every external game top-up, digital code, or subscription vendor integration must implement `SupplierAdapter` and be accessed via `SupplierRegistry`.
   - Do not scatter raw third-party supplier HTTP calls inside `apps/api`, `apps/worker`, or `packages/core`.
5. **Thin transport layers**:
   - `apps/api` validates input with Zod, enforces auth/permissions, delegates business logic to `packages/core`, and returns typed `ApiResponse<T>` JSON.
   - `apps/bot` handles Telegram interaction only; domain state transitions belong in `@orinth/core` / API / workers.
   - `apps/worker` validates every BullMQ job payload with its `@orinth/types` Zod schema before execution.
6. **Path aliases**:
   - Apps use `@/* -> ./src/*`.
   - `packages/ui` **MUST NOT** import `@/*` internally (use relative imports like `../lib/utils` or `@orinth/ui/*`) so Next.js `transpilePackages` never collides with app-level `@/*` aliases.

## 4. Environment Variables & Secrets Policy

- Every app/package environment variable must be declared and validated with Zod in `packages/config/src/env/`.
- Any newly added runtime variable must also be declared in `turbo.json` (`globalPassThroughEnv` or task `env`) so `eslint-plugin-turbo` (`turbo/no-undeclared-env-vars`) stays satisfied.
- `.env.example` files must contain **variable names only** (`KEY=`). Never put real tokens, API keys, secrets, or production credentials in `.env.example`, docs, or source files.
- Never commit `.env`, `.env.local`, or `.env.*.local`.
- Next.js browser variables (`NEXT_PUBLIC_*`) must be accessed via explicit `process.env.NEXT_PUBLIC_*` property lookups so Next.js inlines them correctly at build time.

## 5. Domain & Data Safety Rules

- **Money calculations**: Always represent monetary amounts in **integer minor units** (plus explicit `CurrencyCode`) — never use floating-point arithmetic for prices, margins, balances, or totals.
- **Idempotency**: Order payments, supplier fulfillment requests, and webhook handlers must carry explicit idempotency keys and guard against duplicate execution.
- **Database changes**: Update Drizzle schemas in `packages/db/src/schema/`, re-export from `packages/db/src/schema/index.ts`, and manage migrations via `pnpm db:generate` / `pnpm db:migrate`.
- **Styling**: Use Tailwind CSS 4 tokens from `tooling/tailwind/theme.css` (`@orinth/tailwind-config`) and shared primitives from `@orinth/ui`. Preserve `@source "../";` in `packages/ui/src/styles/globals.css`.

## 6. Required Verification Before Completing Any Task

Run and confirm all checks pass before finishing changes:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm format:check
```
