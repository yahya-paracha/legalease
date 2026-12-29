import { createClient } from "@/lib/db/server";
import { queryOne } from "@/lib/db/pool";
import { getAuthState } from "@/lib/auth/profile";
import {
  getUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/services/notifications";
import {
  NotificationModel,
  NotificationPatchSchema,
} from "@/lib/models/notification.model";
import {
  apiError,
  apiOk,
  apiUnauthorized,
  apiValidationError,
} from "@/lib/core/http-response";
import { getErrorMessage } from "@/lib/errors";

export const NotificationController = {
  async list() {
    try {
      const { user } = await getAuthState();
      if (!user) return apiUnauthorized();

      const notifications = await getUserNotifications(user.id);
      return apiOk({ notifications });
    } catch (err) {
      return apiError(getErrorMessage(err), 500);
    }
  },

  async markRead(request: Request) {
    try {
      const { user } = await getAuthState();
      if (!user) return apiUnauthorized();

      const body = await request.json().catch(() => null);
      const parsed = NotificationPatchSchema.safeParse(body);
      if (!parsed.success) return apiValidationError(parsed.error);

      if (parsed.data.markAll) {
        const res = await markAllNotificationsRead(user.id);
        return apiOk({ success: res.success });
      }

      const res = await markNotificationRead(parsed.data.notificationId!, user.id);
      return apiOk({ success: res.success });
    } catch (err) {
      return apiError(getErrorMessage(err), 500);
    }
  },

  async poll() {
    const db = await createClient();
    if (!db) {
      return apiOk({ unreadNotifications: 0, latestNotificationAt: null, version: "0" });
    }

    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) {
      return apiOk({ unreadNotifications: 0, latestNotificationAt: null, version: "0" });
    }

    try {
      // Single lightweight SQL query returning live change fingerprint across all user-relevant tables
      const row = await queryOne<{
        unread_notifications: number;
        latest_notification_at: string | null;
        version: string;
      }>(
        `
        WITH role_info AS (
          SELECT COALESCE(role, 'citizen') AS role FROM public.profiles WHERE id = $1
        ),
        notif AS (
          SELECT
            COUNT(*) FILTER (WHERE is_read = false)::int AS unread_cnt,
            COUNT(*)::int AS total_cnt,
            MAX(created_at) AS latest_at
          FROM public.notifications
          WHERE user_id = $1
        ),
        appts AS (
          SELECT COUNT(*)::int AS cnt, MAX(updated_at) AS ts
          FROM public.appointments
          WHERE (SELECT role FROM role_info) = 'admin'
             OR citizen_id = $1
             OR lawyer_id = $1
        ),
        msgs AS (
          SELECT COUNT(*)::int AS cnt, MAX(am.created_at) AS ts
          FROM public.appointment_messages am
          JOIN public.appointments a ON a.id = am.appointment_id
          WHERE (SELECT role FROM role_info) = 'admin'
             OR a.citizen_id = $1
             OR a.lawyer_id = $1
        ),
        pays AS (
          SELECT COUNT(*)::int AS cnt, MAX(updated_at) AS ts
          FROM public.payments
          WHERE (SELECT role FROM role_info) = 'admin'
             OR citizen_id = $1
             OR lawyer_id = $1
        ),
        verifs AS (
          SELECT COUNT(*)::int AS cnt, MAX(updated_at) AS ts
          FROM public.lawyer_verifications
          WHERE (SELECT role FROM role_info) = 'admin'
             OR lawyer_id = $1
        ),
        tix AS (
          SELECT COUNT(*)::int AS cnt, MAX(updated_at) AS ts
          FROM public.support_tickets
          WHERE (SELECT role FROM role_info) = 'admin'
             OR user_id = $1
        ),
        docs AS (
          SELECT COUNT(*)::int AS cnt, MAX(updated_at) AS ts
          FROM public.citizen_documents
          WHERE (SELECT role FROM role_info) = 'admin'
             OR citizen_id = $1
        ),
        revs AS (
          SELECT COUNT(*)::int AS cnt, MAX(updated_at) AS ts
          FROM public.reviews
          WHERE (SELECT role FROM role_info) = 'admin'
             OR citizen_id = $1
             OR lawyer_id = $1
        )
        SELECT
          notif.unread_cnt AS unread_notifications,
          notif.latest_at AS latest_notification_at,
          concat_ws(
            '|',
            notif.unread_cnt, notif.total_cnt, COALESCE(notif.latest_at::text, ''),
            appts.cnt, COALESCE(appts.ts::text, ''),
            msgs.cnt, COALESCE(msgs.ts::text, ''),
            pays.cnt, COALESCE(pays.ts::text, ''),
            verifs.cnt, COALESCE(verifs.ts::text, ''),
            tix.cnt, COALESCE(tix.ts::text, ''),
            docs.cnt, COALESCE(docs.ts::text, ''),
            revs.cnt, COALESCE(revs.ts::text, '')
          ) AS version
        FROM notif, appts, msgs, pays, verifs, tix, docs, revs
        `,
        [user.id]
      );

      if (row) {
        return apiOk({
          unreadNotifications: row.unread_notifications ?? 0,
          latestNotificationAt: row.latest_notification_at ?? null,
          version: row.version ?? "0",
        });
      }
    } catch {
      // Fallback to notification-only snapshot if any table check fails
    }

    const snapshot = await NotificationModel.getPollSnapshot(db, user.id);
    return apiOk({
      ...snapshot,
      version: `${snapshot.unreadNotifications}|${snapshot.latestNotificationAt ?? ""}`,
    });
  },
};
