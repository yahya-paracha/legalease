import { HealthController } from "@/lib/controllers";

export async function GET() {
  return HealthController.check();
}
