# LegalEase Pakistan — Flutter Mobile Application

A production-grade cross-platform Flutter application for **LegalEase Pakistan**, featuring AI Legal Assistant (Pakistani statutory knowledge base), Verified Advocate Directory & Booking, Active Taxpayer List (ATL) verification, and encrypted consultation management.

---

## 📱 Features

1. **AI Legal Assistant**:
   - Trained on Pakistani federal statutes (CrPC 1898, PPC 1860, Constitution 1973, Family Courts Act 1964, PECA 2016, Tax laws).
   - Real-time statutory citations and procedural remedies.
   - Dual-engine fallback: Local LegalEase Next.js RAG API or direct Google Gemini Free Tier.

2. **Verified Advocate Directory & Booking**:
   - Filter by major cities (Islamabad, Lahore, Karachi, Rawalpindi, Peshawar).
   - Filter by legal specialization (Criminal Bail, Family Khula & Custody, Corporate, Cybercrime, Tax).
   - In-app consultation booking (Video or Chamber) stored directly in Supabase.

3. **FBR Active Taxpayer (ATL) Verification**:
   - Instant CNIC or NTN lookup.
   - Real-time tax withholding rate calculation and statutory benefit breakdown.

4. **Consultations & Appointments**:
   - Upcoming and past consultation manager.
   - LiveKit video room launcher.

5. **Server Host Configurator**:
   - Tap the network icon in the top bar to set your local computer's LAN IP (`http://192.168.x.x:3000`) or production domain.

---

## 🚀 Getting Started

### Prerequisites
- [Flutter SDK](https://docs.flutter.dev/get-started/install) (>= 3.0.0)
- Android Studio / Xcode / VS Code with Flutter extension
- Connected Android/iOS device or emulator

### Installation & Run

1. Navigate to the `flutter_app` folder:
   ```bash
   cd flutter_app
   ```

2. Install dependencies:
   ```bash
   flutter pub get
   ```

3. Run in debug mode:
   ```bash
   flutter run
   ```

4. Build release APK for Android:
   ```bash
   flutter build apk --release
   ```
   The APK will be generated at `flutter_app/build/app/outputs/flutter-apk/app-release.apk`.
