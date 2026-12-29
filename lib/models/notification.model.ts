import { z } from "zod";
import type { DbClient } from "@/lib/db/client";

export const NotificationPatchSchema = z
  .object({
    notificationId: z.string().uuid().optional(),
    markAll: z.boolean().optional(),
  })
  .refine((d) => Boolean(d.markAll || d.notificationId), {
    message: "Either markAll or notificationId must be provided.",
  });

export const NotificationModel = {
  async getPollSnapshot(db: DbClient, userId: string) {
    const [{ count }, latestRes] = await Promise.all([
      db
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_read", false),
      db
        .from("notifications")
        .select("id, created_at, title, message, type")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    return {
      unreadNotifications: count ?? 0,
      latestNotification: latestRes.data ?? null,
      latestNotificationAt: latestRes.data?.created_at ?? null,
    };
  },
};
