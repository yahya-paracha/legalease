import { AuthController } from "@/lib/controllers";

export async function GET() {
  return AuthController.me();
}
