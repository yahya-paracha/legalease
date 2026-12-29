---
name: nextjs-legalease
description: Build and maintain Next.js 16 App Router pages, Server Actions, Route Handlers, and proxy.ts route protection for LegalEase Pakistan's Citizen, Lawyer, and Admin portals. Use when adding features, API endpoints, or UI components to the web app.
---

# Next.js 16 Architecture (LegalEase Web)

## Core Conventions
- **MVC Architecture**: Keep route handlers in `app/api/**` thin — delegate request validation, RBAC, and response formatting to `lib/controllers/*` and database/Zod schemas to `lib/models/*`. Use `lib/core/http-response.ts` and `lib/core/logger.ts` for ISO/IEC 25010 & 27001 compliance.
- **Health Endpoint**: Verify database connectivity & extensions via `GET /api/health`.
- **Next.js 16 Proxy**: Route protection lives in root `proxy.ts` (verifies `legalease_session` JWT via `jose`). Always re-verify session and role server-side inside layouts, Server Actions, and API Route Handlers using `getAuthState()` from `lib/auth/profile.ts`.
- **Dual Auth Transport**: `lib/db/server.ts` accepts both HttpOnly `legalease_session` cookies (web) and `Authorization: Bearer <jwt>` headers (Flutter mobile app). Every `/api/*` route automatically serves both platforms.
- **Role Portals**:
  - `/citizen/*` — AI legal assistant, lawyer directory, bookings, documents, FBR ATL filer status, file vault, payments
  - `/lawyer/*` — Profile editor, Bar Council verification, availability slots, consultations, earnings, reviews
  - `/admin/*` — Lawyer verification queue, user management, RAG knowledge base, AI routing, ATL datasets, audit logs
- **Video Consultations**: Powered by Jitsi Meet (`JITSI_DOMAIN`), never LiveKit.
- **File Uploads**: Handled by `/api/upload` and `lib/storage/local.ts` (or Cloudinary when configured).

## Verification Workflow
Before finishing any web change, run:
```bash
npm run typecheck
npm run lint
npm run build
```
