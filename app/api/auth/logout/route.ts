import { AuthController } from "@/lib/controllers";

export async function POST() {
  return AuthController.logout();
}
