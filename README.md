# Orinth

Orinth is a monorepo platform for selling **Gaming Top-Ups** and **Premium Subscription Digital Products** across a web storefront, Telegram Mini App, Telegram Bot, and an internal admin dashboard.

## Tech Stack

- **Language**: TypeScript everywhere (`strict` mode + `noUncheckedIndexedAccess`)
- **Monorepo**: pnpm workspaces + Turborepo
- **Frontend (`apps/web`, `apps/admin`)**: Next.js 16 + React 19, Tailwind CSS 4, shadcn/ui, Motion, Lucide, TanStack Query, TanStack Table (admin)
- **API (`apps/api`)**: Hono + Zod validator
- **Telegram Bot (`apps/bot`)**: grammY
- **Database (`packages/db`)**: PostgreSQL + Drizzle ORM
- **Queue / Workers (`apps/worker`)**: Redis + BullMQ
- **Authentication (`packages/auth`)**: Better Auth
- **Tooling**: Shared TypeScript configs, ESLint flat config, Prettier + Tailwind plugin, Zod environment validation

## Monorepo Structure

```text
orinth/
  apps/
    web/        # Next.js 16 storefront & Telegram Mini App (port 3000)
    admin/      # Next.js 16 admin dashboard (port 3001)
    api/        # Hono REST API, Better Auth handler & webhooks (port 4000)
    bot/        # grammY Telegram bot
    worker/     # Redis + BullMQ background jobs
  packages/
    ui/         # Shared design system, Tailwind CSS entry, and shadcn/ui components
    core/       # Pure domain business logic & error types (no framework dependencies)
    db/         # Drizzle ORM schema, pg client, and SQL migrations
    suppliers/  # External supplier integration adapters behind SupplierAdapter
    auth/       # Better Auth server factory and React client helper
    config/     # Shared constants and Zod environment validation schemas
    types/      # Shared Zod schemas, enums, DTOs, and BullMQ job contracts
  tooling/
    typescript/ # Shared tsconfig bases
    eslint/     # Shared ESLint 9 flat configs
    tailwind/   # Shared Tailwind CSS 4 theme tokens & PostCSS config
```

## Where New Code Belongs

| What you are building                         | Where it belongs          | Notes                                                                           |
| --------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------- |
| Shared domain enums, Zod DTOs, job payloads   | `packages/types/src/`     | Zero internal `@orinth/*` runtime dependencies                                  |
| Environment schemas & constants               | `packages/config/src/`    | Validate all runtime env vars with Zod                                          |
| Drizzle tables, relations & SQL migrations    | `packages/db/src/schema/` | Run `pnpm db:generate` after schema updates                                     |
| Better Auth configuration & React auth client | `packages/auth/src/`      | Keep `server.ts` and `client.ts` strictly separated                             |
| External top-up / gift-card / provider APIs   | `packages/suppliers/src/` | Implement `SupplierAdapter` and register in `SupplierRegistry`                  |
| Pricing, order state rules, domain services   | `packages/core/src/`      | **Business logic only** — never import Next, Hono, grammY, BullMQ, or UI        |
| Shared UI primitives, cards, forms, theme CSS | `packages/ui/src/`        | Never use `@/*` inside `packages/ui`; use relative paths or `@orinth/ui/*`      |
| Customer storefront & Telegram Mini App UI    | `apps/web/src/`           | Consumes `@orinth/ui`, `@orinth/auth/client`, `@orinth/types`, `@orinth/config` |
| Internal operations & catalog dashboard UI    | `apps/admin/src/`         | Uses `@tanstack/react-table` and `@tanstack/react-query`                        |
| HTTP endpoints, auth mount, webhook handlers  | `apps/api/src/`           | Thin transport layer delegating business logic to `@orinth/core`                |
| Telegram bot commands, keyboards & callbacks  | `apps/bot/src/`           | Launches Mini App and delegates business actions to API / `@orinth/core`        |
| Queue definitions & background job processors | `apps/worker/src/`        | Uses BullMQ + `@orinth/suppliers` + `@orinth/core` + `@orinth/db`               |

## Infrastructure Strategy (Dev vs Production)

| Environment     | PostgreSQL                                             | Redis / Queue                                                    | Media Storage                                                                                   |
| --------------- | ------------------------------------------------------ | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **Development** | **Neon** (managed PostgreSQL with SSL) or local Docker | **Upstash** (managed Redis over TLS `rediss://`) or local Docker | Local disk (`MEDIA_STORAGE_DRIVER=local`, shared `../../storage/media` served at `/media/*`)    |
| **Production**  | **Aiven** (unified managed PostgreSQL)                 | **Aiven** (unified managed Valkey / Redis)                       | Cloudflare R2 / S3-compatible object storage (`MEDIA_STORAGE_DRIVER=s3`) with custom CDN domain |

> **Note:** Keep real credentials strictly in local gitignored `.env` / `.env.local` files or production secret managers — never commit them to the repository.

## Local Development Setup

### Prerequisites

- Node.js `>= 22.18.0`
- pnpm `>= 10.0.0` (`packageManager` is `pnpm@12.8.1`)
- Docker + Docker Compose (for local PostgreSQL 17 and Redis 7)

### 1. Install dependencies

```bash
pnpm install
```

### 2. Start PostgreSQL and Redis

```bash
docker compose up -d
```

### 3. Configure environment variables

Copy the `.env.example` templates into local `.env` files for each app/package you run (never commit real `.env` files or secrets):

- Root template: `.env.example`
- Web: `apps/web/.env.example` -> `apps/web/.env.local`
- Admin: `apps/admin/.env.example` -> `apps/admin/.env.local`
- API: `apps/api/.env.example` -> `apps/api/.env`
- Bot: `apps/bot/.env.example` -> `apps/bot/.env`
- Worker: `apps/worker/.env.example` -> `apps/worker/.env`
- DB CLI: `packages/db/.env.example` -> `packages/db/.env`

### 4. Push database schema

```bash
pnpm db:push
```

### 5. Start all development servers

```bash
pnpm dev
```

Default local ports:

- `apps/web`: `http://localhost:3000`
- `apps/admin`: `http://localhost:3001`
- `apps/api`: `http://localhost:4000`

## Root Scripts

- `pnpm dev` — Run all workspace `dev` tasks via Turborepo
- `pnpm build` — Build all apps and verify workspace builds via Turborepo
- `pnpm lint` — Run ESLint across all apps and packages
- `pnpm typecheck` — Run `tsc --noEmit` across all apps and packages
- `pnpm test` — Run workspace test suites via Turborepo
- `pnpm format` — Format repository files with Prettier
- `pnpm format:check` — Verify formatting without modifying files
- `pnpm db:generate` — Generate Drizzle SQL migrations in `packages/db/drizzle`
- `pnpm db:migrate` — Apply Drizzle migrations to PostgreSQL
- `pnpm db:push` — Push Drizzle schema directly during local development
- `pnpm db:studio` — Open Drizzle Studio
