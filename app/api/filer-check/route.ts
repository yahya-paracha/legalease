import type { NextRequest } from "next/server";
import { FilerController } from "@/lib/controllers";

export async function GET(request: NextRequest) {
  return FilerController.checkStatus(request);
}
