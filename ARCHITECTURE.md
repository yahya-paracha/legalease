# LegalEase Pakistan — ISO/IEC 25010 & MVC Architecture

## Architectural Pattern: Model-View-Controller (MVC)

LegalEase enforces strict separation of concerns across both the **Next.js 16 Web/API** tier and the **Flutter Mobile** tier.

### Web & API Tier (`d:/legalease`)

| MVC Layer | Directory | Responsibility |
| --- | --- | --- |
| **Model** | `lib/models/` & `lib/db/` | Domain entities, Zod validation schemas (`LoginSchema`, `SignupSchema`, `ProfileUpdateSchema`, `FilerQuerySchema`), and parameterized PostgreSQL 16 data access. |
| **Controller** | `lib/controllers/` & `app/api/` | Request validation, authentication & RBAC checks, business orchestration, structured logging, and standardized HTTP responses (`AuthController`, `AppointmentController`, `FilerController`, `NotificationController`, `HealthController`). Thin route handlers in `app/api/**` delegate directly to controllers. |
| **View** | `app/` (pages/layouts) & `components/` | Server Components and Client Components for Citizen, Lawyer, Admin, and Marketing portals. Zero direct DB access in client bundles. |
| **Core / ISO** | `lib/core/` | Structured JSON logger (`logger.ts`) with credential redaction, and correlation-ID HTTP response envelopes (`http-response.ts`). |

### Flutter Mobile Tier (`flutter_app/lib/`)

| MVC Layer | Directory | Responsibility |
| --- | --- | --- |
| **Model** | `lib/models/` | Immutable Dart data models (`UserProfile`, `Lawyer`, `Appointment`, `ChatMessage`). |
| **Controller** | `lib/controllers/` | Application controllers (`AuthController`, `LawyerController`, `AppointmentController`, `ChatController`, `FilerController`) decoupling UI widgets from transport. |
| **View** | `lib/screens/` | Material UI screens aligned with `AppTheme` (`#0D2B43`, `#0FA176`, `#ECFDF5`, `#64748B`). |
| **Transport** | `lib/services/` | JWT Bearer REST client (`ApiService`), AI RAG client (`AiChatService`), and FBR ATL client (`FilerService`). |

---

## ISO Standards Alignment

### ISO/IEC 25010 (Software Product Quality)
- **Functional Suitability**: Full Citizen, Lawyer, and Admin workflows backed by 37 PostgreSQL 16 tables, `pgvector` RAG, PostGIS geospatial search, and FBR ATL lookups.
- **Reliability & Fault Tolerance**: Connection pooling (`lib/db/pool.ts`), transactional RPC execution (`withUserContext`), and `/api/health` readiness monitoring verifying PostgreSQL latency and active extensions.
- **Maintainability & Modularity**: Strict MVC layering, barrel exports, TypeScript strict mode (`tsc --noEmit`), ESLint validation, and zero dead/unreferenced modules.
- **Portability**: Fully containerized PostgreSQL 16 (`docker/postgres/Dockerfile`) + Next.js 16 (`docker/app/Dockerfile`) orchestrated by `docker-compose.yml`.

### ISO/IEC 27001 (Information Security Controls)
- **Input Validation**: All controller boundaries validate inputs with `zod` schemas before reaching PostgreSQL.
- **SQL Injection Prevention**: 100% parameterized queries (`$1`, `$2`, ...) and strict identifier allow-list regexes in `lib/db/query-builder.ts`.
- **Authentication & Session Hygiene**: `bcryptjs` password hashing, `jose` HS256 JWTs in `HttpOnly; SameSite=Lax` cookies (web) and `Authorization: Bearer` headers (Flutter), `Cache-Control: no-store` on auth endpoints.
- **Audit Logging**: Sensitive fields (`password`, `token`, `authorization`, `secret`, `cookie`) are automatically redacted in `lib/core/logger.ts`.
- **HTTP Security Headers**: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security` enforced in `next.config.ts`.
