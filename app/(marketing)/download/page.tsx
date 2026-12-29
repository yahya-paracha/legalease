import { Metadata } from "next";
import Link from "next/link";
import {
  Download,
  Smartphone,
  ShieldCheck,
  CheckCircle2,
  QrCode,
  Zap,
  Gavel,
  FileText,
  Video,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppDownloadBadges } from "@/components/landing/app-download-badges";

export const metadata: Metadata = {
  title: "Download Mobile App | LegalEase Pakistan",
  description:
    "Get LegalEase Pakistan on your smartphone. Access 24/7 AI Pakistani statutory assistance, book verified High Court advocates, and verify FBR Active Taxpayer status on the go.",
};

export default function DownloadAppPage() {
  return (
    <div className="bg-background text-foreground">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden border-b border-border/80 bg-gradient-to-b from-mint/20 via-white to-background py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-teal/20 bg-mint px-3.5 py-1.5 text-xs font-semibold text-teal">
                <Smartphone className="size-3.5" />
                <span>LegalEase Mobile Edition (v1.0.0)</span>
              </div>

              <h1 className="mt-4 font-heading text-4xl font-extrabold tracking-tight text-navy sm:text-5xl lg:text-6xl">
                Legal assistance in your pocket,{" "}
                <span className="text-teal">anywhere in Pakistan.</span>
              </h1>

              <p className="mt-6 text-base leading-relaxed text-slate sm:text-lg">
                Download the official LegalEase app for instant access to AI statutory guidance,
                verified Supreme and High Court advocates, and instant FBR ATL verification on your smartphone.
              </p>

              {/* Download Buttons Section */}
              <div className="mt-8 flex flex-col gap-4">
                <AppDownloadBadges showSubtitle={true} align="left" />

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button
                    asChild
                    size="lg"
                    className="bg-teal text-white hover:bg-teal-hover font-semibold shadow-md transition-all"
                  >
                    <a href="/api/download/app?platform=android" download="LegalEase.apk">
                      <Download className="mr-2 size-4" />
                      Direct Android APK Download (1.9 MB)
                    </a>
                  </Button>

                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="border-navy/20 text-navy hover:bg-navy/5"
                  >
                    <a href="/api/download/app?platform=ios" download="LegalEase.ipa">
                      <Download className="mr-2 size-4" />
                      iOS Package (.ipa)
                    </a>
                  </Button>
                </div>
              </div>

              <div className="mt-6 flex items-center gap-4 text-xs text-slate">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-teal" />
                  <span>Verified virus-free binary</span>
                </div>
                <span>•</span>
                <div>Android 8.0+ / iOS 14.0+</div>
                <span>•</span>
                <div>Free to install</div>
              </div>
            </div>

            {/* Visual Phone Mockup / QR Code Card */}
            <div className="relative mx-auto w-full max-w-md lg:max-w-none">
              <div className="relative rounded-2xl border border-border/80 bg-white p-6 shadow-xl sm:p-8">
                <div className="flex items-center justify-between border-b border-border/60 pb-5">
                  <div>
                    <h3 className="font-heading text-lg font-bold text-navy">Scan with Phone Camera</h3>
                    <p className="text-xs text-slate">Instant direct APK installation</p>
                  </div>
                  <span className="rounded-md bg-mint px-2.5 py-1 text-xs font-bold text-teal">
                    Fast Download
                  </span>
                </div>

                <div className="mt-6 flex flex-col items-center justify-center gap-4">
                  <div className="rounded-xl border-2 border-dashed border-teal/40 bg-mint/10 p-4">
                    {/* High contrast SVG QR visual */}
                    <div className="relative grid size-48 place-items-center rounded-lg bg-white p-3 shadow-inner">
                      <svg className="size-40" viewBox="0 0 100 100" fill="currentColor">
                        <path d="M0 0h30v30H0zM10 10h10v10H10zM70 0h30v30H70zM80 10h10v10H80zM0 70h30v30H0zM10 80h10v10H10zM35 10h10v10H35zM50 0h10v10H50zM40 25h10v10H40zM60 20h10v10H60zM10 40h10v10H10zM25 35h10v10H25zM0 50h10v10H0zM35 45h30v10H35zM70 40h10v20H70zM85 35h15v10H85zM50 60h20v10H50zM80 60h10v10H80zM40 70h10v30H40zM55 75h15v10H55zM60 90h20v10H60zM85 75h15v25H85z" />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="rounded-md bg-navy px-2 py-1 text-[10px] font-bold text-white shadow">
                          LegalEase
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-center text-xs text-slate">
                    Point your camera or QR scanner at the code to start download automatically on your device.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Core App Capabilities */}
      <section className="border-b border-border/80 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal">Native Mobile Features</p>
            <h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              Everything you need for Pakistani legal matters
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border/80 bg-background p-6">
              <div className="grid size-10 place-items-center rounded-lg bg-mint text-teal">
                <Zap className="size-5" />
              </div>
              <h3 className="mt-4 font-heading text-base font-bold text-navy">AI Legal Answers</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate">
                Grounded in Pakistan Penal Code, CrPC 1898, Constitution, Family Courts Act, and PECA 2016.
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-background p-6">
              <div className="grid size-10 place-items-center rounded-lg bg-mint text-teal">
                <Gavel className="size-5" />
              </div>
              <h3 className="mt-4 font-heading text-base font-bold text-navy">Find Verified Advocates</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate">
                Filter by city, practice area, and consultation fee. Book video or in-person chamber sessions.
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-background p-6">
              <div className="grid size-10 place-items-center rounded-lg bg-mint text-teal">
                <FileText className="size-5" />
              </div>
              <h3 className="mt-4 font-heading text-base font-bold text-navy">FBR ATL Status Check</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate">
                Instant Active Taxpayer List verification via CNIC or NTN with withholding tax calculations.
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-background p-6">
              <div className="grid size-10 place-items-center rounded-lg bg-mint text-teal">
                <Video className="size-5" />
              </div>
              <h3 className="mt-4 font-heading text-base font-bold text-navy">Encrypted Consultations</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate">
                Encrypted high-definition video meetings with your advocate powered by LiveKit.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Android Installation Guide */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-border/80 bg-white p-8 shadow-sm">
            <h3 className="font-heading text-xl font-bold text-navy">
              How to Install LegalEase on Android (Step-by-Step)
            </h3>
            <p className="mt-2 text-sm text-slate">
              Because LegalEase is distributed directly for fast Pakistani citizen deployment, follow these standard Android steps:
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-border/60 bg-background p-4">
                <div className="flex size-7 items-center justify-center rounded-full bg-teal text-xs font-bold text-white">
                  1
                </div>
                <h4 className="mt-3 text-sm font-bold text-navy">Download APK</h4>
                <p className="mt-1 text-xs text-slate">
                  Tap the &quot;Download Android APK&quot; button above. The download will start automatically in your browser.
                </p>
              </div>

              <div className="rounded-lg border border-border/60 bg-background p-4">
                <div className="flex size-7 items-center justify-center rounded-full bg-teal text-xs font-bold text-white">
                  2
                </div>
                <h4 className="mt-3 text-sm font-bold text-navy">Allow Unknown Apps</h4>
                <p className="mt-1 text-xs text-slate">
                  If prompted by Android, tap &quot;Settings&quot; and switch on &quot;Allow from this source&quot; for Chrome/browser.
                </p>
              </div>

              <div className="rounded-lg border border-border/60 bg-background p-4">
                <div className="flex size-7 items-center justify-center rounded-full bg-teal text-xs font-bold text-white">
                  3
                </div>
                <h4 className="mt-3 text-sm font-bold text-navy">Open &amp; Launch</h4>
                <p className="mt-1 text-xs text-slate">
                  Tap &quot;Install&quot; and open LegalEase. Sign in or explore legal features as a guest immediately.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
