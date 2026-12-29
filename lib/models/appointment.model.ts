import type { DbClient } from "@/lib/db/client";

export const AppointmentModel = {
  async findForUser(db: DbClient, userId: string) {
    const { data, error } = await db
      .from("appointments")
      .select(
        "*, lawyer:profiles!appointments_lawyer_id_fkey(id, full_name, email), citizen:profiles!appointments_citizen_id_fkey(id, full_name, email)"
      )
      .or(`citizen_id.eq.${userId},lawyer_id.eq.${userId}`)
      .order("appointment_date", { ascending: false });

    if (error) return { appointments: [], error: error.message };
    return { appointments: data ?? [], error: null };
  },

  async findAllRecent(db: DbClient, limit = 50) {
    const { data, error } = await db
      .from("appointments")
      .select(
        "*, lawyer:profiles!appointments_lawyer_id_fkey(id, full_name, email), citizen:profiles!appointments_citizen_id_fkey(id, full_name, email)"
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) return { appointments: [], error: error.message };
    return { appointments: data ?? [], error: null };
  },
};
