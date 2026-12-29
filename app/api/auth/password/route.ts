import type { NextRequest } from "next/server";
import { AuthController } from "@/lib/controllers";

export async function POST(request: NextRequest) {
  return AuthController.updatePassword(request);
}
