/**
 * LegalEase Individual CNIC Filer / Non-Filer Service
 *
 * Provides exact, structured taxpayer status verification against `public.taxpayers`
 * (synchronized from the official FBR Active Taxpayers List, 13-digit individual CNICs only).
 */

import { lookupTaxpayerStatus } from "@/lib/services/atl-sync";
import {
  VERIFIED_NON_FILER_GUIDANCE,
  type VerifiedFilerGuidance,
} from "@/lib/constants/filer-guidance";

export { VERIFIED_NON_FILER_GUIDANCE, type VerifiedFilerGuidance };

export interface FilerLookupResult {
  found: boolean;
  cnicFormatted: string;
  status: "filer" | "non_filer" | "not_found";
  taxpayerName?: string | null;
  taxpayerType?: string | null;
  taxYear: string | null;
  source: string | null;
  effectiveDate: string | null;
  datasetName: string | null;
  datasetUploadedAt: string | null;
  statusNote?: string | null;
  officialVerificationUrl?: string | null;
  guidance?: VerifiedFilerGuidance | null;
}

/**
 * Normalizes any CNIC string (e.g. "42101-1234567-1" or "4210112345671") to
 * exactly 13 numeric digits. Returns null if invalid.
 */
export function normalizeCnic(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/[^0-9]/g, "");
  if (digits.length !== 13) return null;
  return digits;
}

/**
 * Formats a 13-digit CNIC into standard Pakistani display format: XXXXX-XXXXXXX-X
 */
export function formatCnic(digits: string): string {
  const clean = digits.replace(/[^0-9]/g, "");
  if (clean.length !== 13) return clean || digits;
  return `${clean.slice(0, 5)}-${clean.slice(5, 12)}-${clean.slice(12)}`;
}

/**
 * Looks up an individual 13-digit CNIC in the synchronized FBR ATL `public.taxpayers` table.
 * Returns the 5-step FBR Iris registration guide whenever status is not_found or non_filer.
 */
export async function lookupCitizenFilerStatus(
  rawCnic: string
): Promise<FilerLookupResult> {
  const cleanId = normalizeCnic(rawCnic);
  if (!cleanId) {
    throw new Error("Invalid CNIC format. Please enter a 13-digit Pakistani CNIC.");
  }

  const formatted = formatCnic(cleanId);
  const unified = await lookupTaxpayerStatus(cleanId);
  const status: "filer" | "non_filer" | "not_found" =
    unified.taxStatus === "FILER"
      ? "filer"
      : unified.taxStatus === "NON_FILER"
        ? "non_filer"
        : "not_found";

  return {
    found: status !== "not_found",
    cnicFormatted: formatted,
    status,
    taxpayerName: unified.taxpayerName,
    taxpayerType: unified.taxpayerType,
    taxYear: unified.taxYear,
    source: unified.source || "FBR Active Taxpayers List (ATL)",
    effectiveDate: unified.effectiveDate,
    datasetName: unified.datasetName,
    datasetUploadedAt: unified.lastVerifiedAt,
    statusNote: unified.statusNote,
    officialVerificationUrl: unified.officialVerificationUrl,
    guidance: status !== "filer" ? VERIFIED_NON_FILER_GUIDANCE : null,
  };
}
