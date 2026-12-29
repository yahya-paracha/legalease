import { NotificationController } from "@/lib/controllers";

export async function GET() {
  return NotificationController.list();
}

export async function PATCH(request: Request) {
  return NotificationController.markRead(request);
}
