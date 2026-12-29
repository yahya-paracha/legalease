import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/db/server";
import { ArrowRight, Settings, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PlatformFeeSettingsForm,
  PlatformGeneralSettingsForm,
  PlatformSmtpSettingsForm,
  PlatformStripeSettingsForm,
} from "@/components/admin/settings-forms";

export const metadata: Metadata = {
  title: "Platform Settings, SMTP & Stripe Sandbox | LegalEase Admin",
  description:
    "Configure consultation fee policy, SMTP/IMAP email notifications, Stripe Sandbox payment gateway, and platform defaults.",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const supabase = await createClient();

  const settingsMap: Record<string, string> = {
    platform_name: "LegalEase",
    support_email: "support@legalease.pk",
    booking_advance_days: "60",
    cancellation_cutoff_hours: "24",
    livekit_url:
      process.env.LIVEKIT_URL ||
      process.env.NEXT_PUBLIC_LIVEKIT_URL ||
      "wss://livekit.legaleasehelp.cloud",
    platform_fee_type: "percentage",
    platform_fee_value: "10",
    tax_percentage: "0",
    consultation_agreement_version: "1.0",
    currency: "PKR",
    smtp_enabled: "false",
    smtp_host: process.env.SMTP_HOST || "smtp.gmail.com",
    smtp_port: process.env.SMTP_PORT || "587",
    smtp_secure: "false",
    smtp_user: process.env.SMTP_USER || "",
    smtp_pass: process.env.SMTP_PASS || "",
    smtp_from_email: process.env.SMTP_FROM_EMAIL || "notifications@legalease.pk",
    smtp_from_name: process.env.SMTP_FROM_NAME || "LegalEase Notifications",
    imap_enabled: "false",
    imap_host: process.env.IMAP_HOST || "imap.gmail.com",
    imap_port: process.env.IMAP_PORT || "993",
    imap_user: process.env.IMAP_USER || "",
    imap_pass: process.env.IMAP_PASS || "",
    stripe_enabled: "true",
    stripe_sandbox_mode: "true",
    stripe_publishable_key:
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
      process.env.STRIPE_PUBLISHABLE_KEY ||
      "",
    stripe_secret_key: process.env.STRIPE_SECRET_KEY || "",
    stripe_webhook_secret: process.env.STRIPE_WEBHOOK_SECRET || "",
    stripe_currency: process.env.STRIPE_CURRENCY || "pkr",
  };

  const feeRes = supabase
    ? await supabase.from("platform_settings").select("key, value")
    : { data: null };

  if (feeRes?.data) {
    feeRes.data.forEach((r: { key: string; value: string }) => {
      if (r.value !== "") {
        settingsMap[r.key] = r.value;
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="font-heading text-2xl font-bold text-[#0A2843] flex items-center gap-2">
          <Settings className="size-6 text-[#0CA275]" />
          Platform Policies, SMTP Notifications &amp; Stripe Sandbox
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Centralized management for consultation fee structure, outbound SMTP &amp; inbound
          IMAP email notifications, Stripe Sandbox escrow checkout, and platform defaults.
        </p>
      </div>

      <div className="space-y-6">
        <Card className="border-teal/30 bg-teal/5">
          <CardHeader className="py-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-teal/15 p-2 text-teal">
                  <Sparkles className="size-5" />
                </div>
                <div>
                  <CardTitle className="font-heading text-base text-[#0A2843]">
                    Legal RAG &amp; OpenRouter Settings
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Set your OpenRouter API key and Model ID for the Citizen Legal RAG Chat.
                  </CardDescription>
                </div>
              </div>
              <Button asChild size="sm" className="bg-[#0A2843] hover:bg-[#0A2843]/90 text-white text-xs shrink-0">
                <Link href="/admin/rag">
                  Configure OpenRouter RAG
                  <ArrowRight className="size-3.5 ml-1.5" />
                </Link>
              </Button>
            </div>
          </CardHeader>
        </Card>

        <PlatformSmtpSettingsForm initialSettings={settingsMap} />
        <PlatformStripeSettingsForm initialSettings={settingsMap} />
        <PlatformGeneralSettingsForm initialSettings={settingsMap} />
        <PlatformFeeSettingsForm initialSettings={settingsMap} />
      </div>
    </div>
  );
}
