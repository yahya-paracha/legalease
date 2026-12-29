---
name: postgresql-docker
description: Manage the Dockerized PostgreSQL 16 database (pgvector + PostGIS), schema migrations, native JWT authentication, and parameterized database queries for LegalEase Pakistan. Use when modifying database tables, RPC functions, Docker Compose services, or authentication.
---

# PostgreSQL 16 & Docker Operations

LegalEase Pakistan runs on **pure PostgreSQL 16** with `pgvector`, `postgis`, `pgcrypto`, and `uuid-ossp` inside Docker — with zero external BaaS dependencies.

## Directory Layout
- `docker-compose.yml` — Services: `postgres` (default), `app` (`--profile full`), `pgadmin` (`--profile tools`)
- `docker/postgres/Dockerfile` — `pgvector/pgvector:pg16` + `postgresql-16-postgis-3`
- `docker/postgres/init/01-extensions.sql` — Extension bootstrap inside `extensions` schema
- `docker/postgres/init/02-schema.sql` — Full idempotent schema (kept in sync with `database/schema.sql`)
- `database/schema.sql` — Canonical SQL source of truth
- `lib/db/` — Connection pool (`pool.ts`), parameterized query builder (`query-builder.ts`), relation registry (`relations.ts`), native auth (`auth.ts`), server/admin/browser clients

## Essential Commands
```bash
# Start PostgreSQL 16 container
npm run db:up

# Apply schema idempotently
npm run db:migrate

# Seed admin, 6 verified lawyers, and test citizens
npm run db:seed

# Start full stack (Postgres + Next.js production container)
docker compose --profile full up -d --build

# Stop containers
npm run db:down
```

## Engineering Rules
1. **Always parameterize SQL**: Never interpolate user input into SQL strings. Use `lib/db/server.ts` (`createClient()`) for request-scoped queries or `lib/db/pool.ts` (`query(sql, params)`).
2. **Never import server DB modules in Client Components**: Client Components (`"use client"`) must only use `lib/db/browser.ts` or `/api/*` routes.
3. **Register new foreign keys**: Whenever adding a new relational `.select(...)` join, add its constraint mapping to `lib/db/relations.ts`.
4. **Auth context in RPCs**: Stored functions reading `public.current_user_id()` rely on `withUserContext(userId, ...)` setting `app.current_user_id` inside the transaction.
5. **Keep `database/schema.sql` and `docker/postgres/init/02-schema.sql` identical** when changing schema definitions.
