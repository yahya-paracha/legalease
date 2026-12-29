import { z } from "zod";
import type { DbClient } from "@/lib/db/client";
import { lookupTaxpayerStatus } from "@/lib/services/atl-sync";

export const FilerQuerySchema = z.object({
  query: z
    .string()
    .trim()
    .transform((v) => v.replace(/[^0-9]/g, ""))
    .refine((v) => v.length === 13, {
      message: "Please provide a valid 13-digit Pakistani CNIC.",
    }),
});

export interface FilerLookupResult {
  isFiler: boolean;
  active: boolean;
  identifier: string;
  status: string;
  filingDate: string | null;
  source: string;
  effectiveDate: string | null;
  datasetName: string | null;
}

export const FilerModel = {
  async lookupActiveStatus(
    _db: DbClient,
    rawQuery: string,
    cleanDigits: string
  ): Promise<{ result: FilerLookupResult | null; error: string | null }> {
    try {
      const unified = await lookupTaxpayerStatus(cleanDigits);
      const isFiler = unified.taxStatus === "FILER";

      return {
        result: {
          isFiler,
          active: isFiler,
          identifier: rawQuery,
          status: isFiler
            ? "active"
            : unified.taxStatus === "NON_FILER"
              ? "inactive"
              : "not_found",
          filingDate: unified.taxYear,
          source: unified.source || "FBR ATL",
          effectiveDate: unified.effectiveDate,
          datasetName: unified.datasetName,
        },
        error: null,
      };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : "FBR ATL lookup failed.",
      };
    }
  },
};
