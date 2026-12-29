import { AppointmentController } from "@/lib/controllers";

export async function GET() {
  return AppointmentController.listForCurrentUser();
}
