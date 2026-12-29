# LegalEase PostgreSQL Database

This directory contains the canonical PostgreSQL 16 schema (`schema.sql`) for LegalEase Pakistan.

## Extensions Required
- `pgvector` (`extensions.vector`) — semantic search over Pakistani statutes & case law
- `postgis` (`extensions.geography`) — geospatial lawyer discovery
- `pgcrypto` (`extensions.crypt`, `extensions.gen_salt`, `extensions.gen_random_uuid`) — password hashing & UUIDs
- `uuid-ossp`

## Running Locally with Docker
```bash
docker compose up -d postgres
```
PostgreSQL automatically runs `docker/postgres/init/01-extensions.sql` and `docker/postgres/init/02-schema.sql` on first boot.

## Re-applying Schema Idempotently
```bash
npm run db:migrate
```
