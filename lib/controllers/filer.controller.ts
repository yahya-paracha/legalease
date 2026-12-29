import type { NextRequest } from "next/server";
import { FilerQuerySchema } from "@/lib/models/filer.model";
import { lookupTaxpayerStatus } from "@/lib/services/atl-sync";
import {
  apiError,
  apiOk,
  apiValidationError,
} from "@/lib/core/http-response";

export const FilerController = {
  async checkStatus(request: NextRequest) {
    const rawQuery = request.nextUrl.searchParams.get("query") ?? "";
    const parsed = FilerQuerySchema.safeParse({ query: rawQuery });
    if (!parsed.success) return apiValidationError(parsed.error);

    try {
      const result = await lookupTaxpayerStatus(rawQuery);
      return apiOk({
        ...result,
        // Backward-compatible keys expected by existing web & Flutter clients
        name: result.taxpayerName,
        status:
          result.taxStatus === "FILER"
            ? "active"
            : result.taxStatus === "NON_FILER"
              ? "non_filer"
              : "unknown",
        filingDate: result.taxYear,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Lookup failed";
      return apiError(message, 500);
    }
  },
};
