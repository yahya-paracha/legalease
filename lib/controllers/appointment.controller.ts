import { createClient } from "@/lib/db/server";
import { getAuthState } from "@/lib/auth/profile";
import { AppointmentModel } from "@/lib/models/appointment.model";
import {
  apiError,
  apiOk,
  apiServiceUnavailable,
  apiUnauthorized,
} from "@/lib/core/http-response";

export const AppointmentController = {
  async listForCurrentUser() {
    const db = await createClient();
    if (!db) return apiServiceUnavailable();

    const { user, profile } = await getAuthState();
    if (!user) return apiUnauthorized();

    const isAdmin = profile?.role === "admin" || user.role === "admin";
    const { appointments, error } = isAdmin
      ? await AppointmentModel.findAllRecent(db)
      : await AppointmentModel.findForUser(db, user.id);

    if (error) return apiError(error, 500);

    return apiOk({ appointments });
  },
};
