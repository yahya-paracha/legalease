import type { NextRequest } from "next/server";
import { AuthController } from "@/lib/controllers";

export async function PATCH(request: NextRequest) {
  return AuthController.updateProfile(request);
}
