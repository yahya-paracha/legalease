import { NotificationController } from "@/lib/controllers";

export async function GET() {
  return NotificationController.poll();
}
