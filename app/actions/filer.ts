"use server";

import {
  lookupCitizenFilerStatus,
  normalizeCnic,
  type FilerLookupResult,
} from "@/lib/services/filer";

export interface ActionResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

/**
 * Server action: Citizen lookup of 13-digit Individual CNIC status against `public.taxpayers`.
 * Never sends the CNIC to external AI or third parties.
 */
export async function lookupCnicStatusAction(
  rawCnic: string
): Promise<ActionResult<FilerLookupResult>> {
  try {
    const cleanId = normalizeCnic(rawCnic);
    if (!cleanId) {
      return {
        ok: false,
        error: "Invalid CNIC. Please enter a valid 13-digit Pakistani CNIC (e.g. 42101-1234567-1).",
      };
    }

    const result = await lookupCitizenFilerStatus(cleanId);
    return { ok: true, data: result };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error checking filer status.";
    return { ok: false, error: message };
  }
}
