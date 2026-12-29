"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Download, Smartphone, CheckCircle2 } from "lucide-react";

interface AppDownloadBadgesProps {
  className?: string;
  showSubtitle?: boolean;
  align?: "left" | "center" | "right";
  theme?: "dark" | "light";
}

export function AppDownloadBadges({
  className = "",
  showSubtitle = true,
  align = "left",
  theme = "light",
}: AppDownloadBadgesProps) {
  const [downloadTriggered, setDownloadTriggered] = useState<string | null>(null);

  const handleDownloadClick = (platform: "android" | "ios") => {
    setDownloadTriggered(platform);
    setTimeout(() => setDownloadTriggered(null), 4000);
  };

  const alignClasses =
    align === "center"
      ? "items-center text-center justify-center"
      : align === "right"
      ? "items-end text-right justify-end"
      : "items-start text-left justify-start";

  const subtitleColor = theme === "dark" ? "text-emerald-400" : "text-teal";

  return (
    <div className={`flex flex-col gap-2.5 ${alignClasses} ${className}`}>
      {showSubtitle && (
        <div className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${subtitleColor}`}>
          <Smartphone className="size-3.5" />
          <span>Get the LegalEase App on your phone</span>
        </div>
      )}

      {/* Official Badges matching the App Store and Google Play styling from screenshot */}
      <div className={`flex flex-wrap items-center gap-3 ${align === "center" ? "justify-center" : ""}`}>
        {/* Apple App Store Badge */}
        <a
          href="/api/download/app?platform=ios"
          download="LegalEase.ipa"
          onClick={() => handleDownloadClick("ios")}
          title="Download LegalEase for iOS (iPhone/iPad)"
          className="group relative inline-flex h-[52px] min-w-[172px] items-center gap-3 rounded-lg border border-neutral-800 bg-black px-4 py-2 text-white shadow-sm transition-all duration-200 hover:scale-[1.03] hover:border-teal hover:shadow-lg hover:shadow-black/30 focus:outline-none focus:ring-2 focus:ring-teal active:scale-95"
        >
          {/* Classic Phone Icon with screen and home button matching user's image */}
          <svg
            className="h-8 w-6 shrink-0 transition-transform group-hover:scale-105"
            viewBox="0 0 28 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect x="1.5" y="1.5" width="25" height="41" rx="5.5" stroke="white" strokeWidth="2.5" />
            <rect x="4" y="6.5" width="20" height="27" rx="1.5" fill="white" />
            <circle cx="14" cy="38" r="1.75" fill="white" />
            <line x1="11" y1="4" x2="17" y2="4" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <div className="flex flex-col text-left leading-tight">
            <span className="text-[10px] font-medium tracking-tight text-white/90">Available on the</span>
            <span className="font-heading text-[17px] font-bold tracking-tight text-white">App Store</span>
          </div>
        </a>

        {/* Google Play Store Badge (Direct APK Download) */}
        <a
          href="/api/download/app?platform=android"
          download="LegalEase.apk"
          onClick={() => handleDownloadClick("android")}
          title="Download LegalEase for Android (Direct APK)"
          className="group relative inline-flex h-[52px] min-w-[172px] items-center gap-3 rounded-lg border border-neutral-800 bg-black px-4 py-2 text-white shadow-sm transition-all duration-200 hover:scale-[1.03] hover:border-teal hover:shadow-lg hover:shadow-black/30 focus:outline-none focus:ring-2 focus:ring-teal active:scale-95"
        >
          {/* Google Play Icon SVG with exact official multi-colored gradient paths */}
          <svg className="size-7 shrink-0 transition-transform group-hover:scale-105" viewBox="0 0 512 512">
            <path
              fill="#00F076"
              d="M380.9 238.2L91.2 70.8c-7.9-4.6-17.7-4.5-25.5.3L273.4 256 65.7 440.9c7.8 4.8 17.6 4.9 25.5.3l289.7-167.4c14.2-8.2 14.2-27.4 0-35.6z"
            />
            <path
              fill="#00D2FF"
              d="M48.1 36.1C44.7 41.7 42.7 48.7 42.7 57v398c0 8.3 2 15.3 5.4 20.9L273.4 256 48.1 36.1z"
            />
            <path
              fill="#FF3A44"
              d="M273.4 256l107.5 107.5-289.7 167.4c-7.9 4.6-17.7 4.5-25.5-.3L273.4 256z"
            />
            <path
              fill="#FFC400"
              d="M380.9 238.2L273.4 256 65.7 71.1c7.8-4.8 17.6-4.9 25.5-.3l289.7 167.4z"
            />
          </svg>
          <div className="flex flex-col text-left leading-tight">
            <span className="text-[9px] font-bold uppercase tracking-wide text-white/90">ANDROID APP ON</span>
            <span className="font-heading text-[17px] tracking-tight text-white">
              <span className="font-bold">Google</span> <span className="font-normal">play</span>
            </span>
          </div>
        </a>
      </div>

      {/* Confirmation feedback when user clicks */}
      {downloadTriggered && (
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
          <CheckCircle2 className="size-3.5 text-emerald-600" />
          <span>LegalEase {downloadTriggered === "android" ? "Android APK" : "iOS App"} downloading directly to your device!</span>
        </div>
      )}
    </div>
  );
}

const APP_SCREENSHOTS = [
  {
    id: "login",
    label: "Sign In",
    src: "/screenshots/app-login.jpg",
    alt: "LegalEase mobile app Sign In screen",
  },
  {
    id: "dashboard",
    label: "Portal Home",
    src: "/screenshots/app-dashboard.jpg",
    alt: "LegalEase mobile app Advocate & Citizen Portal dashboard",
  },
  {
    id: "signup",
    label: "Create Account",
    src: "/screenshots/app-signup.jpg",
    alt: "LegalEase mobile app Citizen and Advocate registration screen",
  },
] as const;

/**
 * Full-width Landing Page Feature Showcase for the Mobile App.
 */
export function MobileAppShowcaseSection() {
  const [activeId, setActiveId] = useState<(typeof APP_SCREENSHOTS)[number]["id"]>("dashboard");

  const activeIdx = APP_SCREENSHOTS.findIndex((s) => s.id === activeId);
  const leftScreen = APP_SCREENSHOTS[(activeIdx + 2) % APP_SCREENSHOTS.length];
  const centerScreen = APP_SCREENSHOTS[activeIdx];
  const rightScreen = APP_SCREENSHOTS[(activeIdx + 1) % APP_SCREENSHOTS.length];

  return (
    <section className="relative overflow-hidden border-y border-border/80 bg-gradient-to-b from-slate-50 via-white to-slate-50/50 py-16 sm:py-20">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
          {/* Left copy */}
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal/20 bg-mint px-3.5 py-1.5 text-xs font-semibold text-teal">
              <Smartphone className="size-3.5" />
              <span>Available for Android & iOS</span>
            </div>

            <h2 className="font-heading text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">
              Take LegalEase with you.{" "}
              <span className="text-teal">Everywhere you go.</span>
            </h2>

            <p className="text-base leading-relaxed text-slate">
              Access Pakistan Code & Sindh Code laws, conduct encrypted LiveKit video consultations with verified advocates, and verify your FBR active taxpayer status on the move.
            </p>

            <ul className="space-y-3 pt-1 text-sm text-slate-700">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="size-4 shrink-0 text-teal" />
                <span>One-to-one encrypted LiveKit video consultation rooms</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="size-4 shrink-0 text-teal" />
                <span>Instant Pakistani statutory AI advice with official citations</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="size-4 shrink-0 text-teal" />
                <span>FBR ATL 13-digit CNIC verification & tax penalty guidelines</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="size-4 shrink-0 text-teal" />
                <span>Real-time push notifications for case updates & appointments</span>
              </li>
            </ul>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="/api/download/app?platform=android"
                download="LegalEase.apk"
                className="inline-flex items-center gap-2.5 rounded-xl bg-teal px-6 py-3.5 text-sm font-bold text-white shadow-md shadow-teal/20 transition-all hover:bg-teal-hover active:scale-95"
              >
                <Smartphone className="size-4" />
                <span>Download LegalEase App (APK)</span>
                <Download className="size-4 opacity-80" />
              </a>
              <span className="text-xs font-medium text-slate">
                Android 8.0+ · Free Direct Download
              </span>
            </div>
          </div>

          {/* Right Real Mobile App Screenshots Showcase */}
          <div className="flex flex-col items-center gap-5">
            {/* Desktop / Tablet 3-phone fanned gallery; Mobile single focused phone */}
            <div className="relative flex w-full items-center justify-center py-2">
              {/* Left flanking screenshot (sm+) */}
              <button
                type="button"
                onClick={() => setActiveId(leftScreen.id)}
                aria-label={`View ${leftScreen.label} screenshot`}
                className="hidden sm:block relative z-10 -mr-10 w-44 md:w-48 -rotate-3 scale-90 cursor-pointer overflow-hidden rounded-[26px] border-4 border-navy/90 bg-navy p-1 shadow-xl opacity-85 transition-all duration-300 hover:scale-95 hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-teal"
              >
                <div className="overflow-hidden rounded-[20px] bg-white">
                  <Image
                    src={leftScreen.src}
                    alt={leftScreen.alt}
                    width={720}
                    height={1600}
                    className="h-auto w-full object-cover"
                  />
                </div>
              </button>

              {/* Center active screenshot */}
              <div className="relative z-20 w-56 sm:w-60 md:w-64 overflow-hidden rounded-[32px] border-[5px] border-navy bg-navy p-1.5 shadow-2xl shadow-navy/25 transition-all duration-300">
                <div className="overflow-hidden rounded-[24px] bg-white">
                  <Image
                    src={centerScreen.src}
                    alt={centerScreen.alt}
                    width={720}
                    height={1600}
                    className="h-auto w-full object-cover"
                    priority
                  />
                </div>
              </div>

              {/* Right flanking screenshot (sm+) */}
              <button
                type="button"
                onClick={() => setActiveId(rightScreen.id)}
                aria-label={`View ${rightScreen.label} screenshot`}
                className="hidden sm:block relative z-10 -ml-10 w-44 md:w-48 rotate-3 scale-90 cursor-pointer overflow-hidden rounded-[26px] border-4 border-navy/90 bg-navy p-1 shadow-xl opacity-85 transition-all duration-300 hover:scale-95 hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-teal"
              >
                <div className="overflow-hidden rounded-[20px] bg-white">
                  <Image
                    src={rightScreen.src}
                    alt={rightScreen.alt}
                    width={720}
                    height={1600}
                    className="h-auto w-full object-cover"
                  />
                </div>
              </button>
            </div>

            {/* Screen selector pills */}
            <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white p-1 shadow-xs">
              {APP_SCREENSHOTS.map((screen) => {
                const isActive = screen.id === activeId;
                return (
                  <button
                    key={screen.id}
                    type="button"
                    onClick={() => setActiveId(screen.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? "bg-navy text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-100 hover:text-navy"
                    }`}
                  >
                    {screen.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
