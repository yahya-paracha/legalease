# LegalEase Pakistan — AI-Powered Legal Intelligence & Advocate Discovery Platform

![LegalEase Branding](public/logo-brand.png)

> **"Legal Help. Made Easier."**  
> Democratizing access to Pakistani statutory law, Bar Council–verified advocates, encrypted LiveKit video consultations, automated legal drafting, and FBR Individual ATL (CNIC) verification — across **Web (Next.js 16)** and **Mobile (Flutter)**.

**Production Portal:** [https://legaleasehelp.cloud](https://legaleasehelp.cloud)

---

## Executive Summary

**LegalEase** is a full-stack legal-tech platform built specifically for the legal framework of **Pakistan** (Pakistan Federal Code, Sindh Code, Provincial & Pakistan Bar Council regulations, and FBR Active Taxpayers List).

1. **AI Legal Assistant (`/citizen/ai-assistant` & Flutter `AI Legal` tab)**: Statutory RAG assistant powered by PostgreSQL `pgvector` + OpenRouter citing the Pakistan Penal Code (PPC), CrPC, Family Courts Act 1964, Rent Laws, PECA 2016, and Consumer Protection laws, with proactive verified advocate matching.
2. **Citizen Portal (`/citizen` & Flutter Citizen Mode)**: Search & bookmark verified advocates by city/practice area, book consultations with real chamber slot lookup, join encrypted **LiveKit** video chambers, draft Pakistani legal notices & affidavits, and check 13-digit CNIC Individual FBR ATL status.
3. **Advocate Practice Portal (`/lawyer` & Flutter Advocate Mode)**: Manage chamber profiles, Bar Council verification, weekly availability & time-off schedules, client consultation rooms, private case notes, and 1Link/IBAN payout details.
4. **Admin Governance Dashboard (`/admin`)**: Bar Council verification queue, unified **Individual FBR ATL Registry** (13-digit CNICs only, live streaming sync logs, instant CNIC lookup, and paginated taxpayer explorer), RAG knowledge-base manager, review moderation, and support desk.
5. **Flutter Mobile Application (`flutter_app/`)**: Complete cross-platform mobile app (Android/iOS/Desktop) with direct Android APK download via `/api/download/app?platform=android`.

---

## Brand Identity & Design System

| Token | Hex Code | Visual Role |
| :--- | :--- | :--- |
| **Deep Navy (Primary)** | `#0d2b43` | Headers, navigation bars, primary surfaces, user chat bubbles |
| **Emerald Green (Accent)** | `#0fa176` | Action triggers, verified badges, active states, AI highlights |
| **Mint Soft** | `#ecfdf5` | Subtle highlights, badges, selected chips |
| **Pure White** | `#ffffff` | Cards, forms, modal surfaces |
| **Slate** | `#64748b` | Secondary copy, metadata, icons |

---

## Key Features & Modules

### 1. Individual FBR ATL Verification & Admin Registry
- **Individual Taxpayers Only (13-digit CNIC)**: Synchronizes directly from the official FBR ATL Excel file via low-memory streaming (`lib/services/atl-stream-parser.ts`), filtering strictly to 13-digit Individual CNICs and excluding company/AOP NTNs.
- **Step-by-Step "How to Become a Filer" Guide**: Whenever a CNIC is not found or inactive, Citizens, Admins, and Flutter users automatically receive the 5-step FBR Iris registration & return filing guide (Income Tax Ordinance 2001).
- **Admin ATL Workspace (`/admin/filer-status`)**: Unified workspace with live sync progress polling, 4 KPI cards, instant CNIC verification, paginated All Individual Records table, and detailed Sync Audit Logs.

### 2. Strict Input Field Constraints (Web & Flutter Parity)
Centralized validation & input formatters enforced across both Web ([field-constraints.ts](lib/validation/field-constraints.ts)) and Flutter ([validators.dart](flutter_app/lib/utils/validators.dart)):
- **Full Name**: 2–120 characters, letters/spaces/dots/hyphens only.
- **Email**: Standard format, max 254 characters.
- **Password**: 8–128 characters, requires letters + numbers, confirmation match, and live strength meter.
- **Pakistani Phone**: Auto-formatted `+92 3XX XXXXXXX` / `03XX-XXXXXXX` validation.
- **CNIC**: Strictly 13 digits with automatic `XXXXX-XXXXXXX-X` formatting.
- **Pakistani IBAN**: Auto-uppercased 24-character `PK..` validation for advocate payouts.
- **Chamber & Booking Fields**: Experience (0–65 yrs), Fee (PKR 500–250,000), Subjects (5–140 chars), Notes/Descriptions with live character counters, and Bar license format validation.

### 3. Flutter Mobile Application (`flutter_app/`)
- **Role-Aware 5-Tab Navigation**: `Home`, `AI Legal`, `Lawyers` (Citizen) / `Practice` (Advocate), `Consults`, and `More` (`Docs & Drafter`, `ATL Filer`, `Support`, `Account`).
- **6 Pakistani Legal Document Templates**: Recovery/Cheque Notice (§ 489-F), Tenancy Notice, Defamation Notice, Power of Attorney, Affidavit, and Consumer Court Notice — with live preview and vault storage.
- **Direct APK Distribution**: Download buttons in the website header, landing showcase, and footer serve the release APK via `/api/download/app?platform=android`.

---

## Technology Stack

- **Web Framework**: Next.js 16 (App Router, Turbopack, Server Actions, Route Handlers)
- **Mobile Framework**: Flutter 3.x (Material 3, responsive mobile/tablet/desktop layouts)
- **Language**: TypeScript (strict mode) & Dart 3
- **Styling & UI**: Tailwind CSS v4, shadcn/ui (Radix UI), Lucide Icons
- **Database**: Self-hosted PostgreSQL 16 with `pgvector` (35 optimized tables, 103 indexes)
- **AI Engine**: OpenRouter statutory RAG pipeline over indexed Pakistani enactments
- **Video Chambers**: Self-hosted LiveKit (`wss://livekit.legaleasehelp.cloud`)
- **Deployment**: Docker Compose (`docker-compose.yml`)

---

## GitHub Branching Strategy

| Branch | Purpose |
| :--- | :--- |
| `main` | Production-ready integrated web, API, database, and mobile codebase |
| `test` | QA & testing branch containing unit/widget tests (`flutter_app/test/`) and system verification scripts |
| `app` | Dedicated Flutter mobile application branch (`flutter_app/` screens, validators, models, services, tests) |
| `feature/web-field-constraints` | Centralized web input constraints, formatters, counters, and password strength checks across all forms |
| `feature/atl-individual-cnic` | Individual 13-digit CNIC FBR ATL engine, Admin ATL Workspace with live logs, 5-step FBR Iris guide, and DB optimization |
| `feature/app-download-portal` | Header, landing showcase, and footer Android/iOS app download buttons + release APK distribution |

---

## Project Structure

```text
legalease/
├── app/                         # Next.js 16 App Router (Marketing, Citizen, Lawyer, Admin, API)
├── components/                  # UI primitives & feature components (admin, auth, citizen, lawyer, dashboard)
├── database/                    # PostgreSQL 16 schema & SQL migrations
├── docker/                      # Dockerfiles for PostgreSQL 16 + Next.js
├── flutter_app/                 # Complete Flutter mobile application
│   ├── lib/
│   │   ├── config/              # Brand theme & API environment config
│   │   ├── controllers/         # MVC controllers
│   │   ├── models/              # Domain models (User, Lawyer, Appointment, RAG Chat, Availability)
│   │   ├── screens/             # Auth, Home, AI Legal, Lawyers, Practice, Consults, Docs, ATL, Support, Profile
│   │   ├── services/            # REST JWT client, FBR ATL client, realtime sync
│   │   └── utils/               # Centralized field constraints & input formatters
│   └── test/                    # Flutter unit & widget test suite
├── lib/                         # Shared backend services, controllers, models, DB pool, RAG, validation
├── public/                      # Brand assets & compiled Android APK (public/downloads/LegalEase.apk)
└── scripts/                     # DB migration, ATL ingestion, knowledgebase vectorization & verification
```

---

## Getting Started

### Web & API (Next.js 16 + PostgreSQL 16)
```bash
npm install
# Configure .env.local with DATABASE_URL, JWT_SECRET, OPENROUTER_API_KEY, LIVEKIT_*
npm run dev
```

### Type Check & Verification
```bash
npx next typegen && npx tsc --noEmit
```

### Flutter Mobile App
```bash
cd flutter_app
flutter pub get
flutter test
flutter build apk --release
```

### Sync Individual FBR ATL CNICs (CLI)
```bash
npx tsx scripts/ingest-atl.ts --force
```

---

## Legal & Compliance Disclaimer

*LegalEase is an AI-assisted legal information and advocate discovery platform. Statutory explanations and drafted notices are for informational and educational purposes under Pakistani law and do not constitute formal legal representation. Always consult a Bar Council–enrolled Advocate for court proceedings.*

## License
Proprietary — Final Year Project (FYP), KIET BSCS. All rights reserved.
