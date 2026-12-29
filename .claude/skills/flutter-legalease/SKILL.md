---
name: flutter-legalease
description: Develop, maintain, and build the LegalEase Pakistan Flutter mobile application in flutter_app/. Use when editing Dart screens, models, theme, or REST API integration with the PostgreSQL-backed Next.js API.
---

# LegalEase Flutter Mobile App

## Architecture (`flutter_app/`)
- `lib/config/env.dart` — Backend API base URL (`API_BASE_URL` via `--dart-define`, defaults to `http://10.0.2.2:3000` on Android emulator / `http://localhost:3000` on desktop/web)
- `lib/config/theme.dart` — LegalEase brand palette: Navy `#0D2B43`, Emerald `#0FA176`, Mint `#ECFDF5`, Slate `#64748B`
- `lib/services/api_service.dart` — Singleton HTTP + JWT Bearer client (`SharedPreferences` token persistence) talking to `/api/auth/*`, `/api/lawyers/*`, `/api/appointments/*`, `/api/notifications`, `/api/legal/chat`, and `/api/filer/*`
- `lib/screens/` — Splash, Auth, Main Navigation, Legal AI Chat, Lawyers Directory, Appointments, Filer Status (ATL), Notifications

## Essential Commands
```bash
cd flutter_app
flutter pub get
flutter analyze
flutter test
flutter build apk --release --dart-define=API_BASE_URL=https://your-domain.com
```

## Rules
1. Never add Supabase packages (`supabase_flutter`) back to `pubspec.yaml`.
2. Always send `Authorization: Bearer <token>` via `ApiService` for authenticated routes.
3. Keep all UI colors aligned with `LegalEaseTheme` in `lib/config/theme.dart`.
