import { Client } from "pg";
import { getDatabaseUrl } from "@/lib/config/database";
import { logger } from "@/lib/core/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Real-Time Server-Sent Events (SSE) endpoint backed by PostgreSQL LISTEN/NOTIFY.
 * Clients receive live INSERT / UPDATE / DELETE events for `legal_documents`,
 * `appointments`, `notifications`, `payments`, `consultation_sessions`, etc.
 */
export async function GET(request: Request) {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    return new Response("Database not configured", { status: 503 });
  }

  const encoder = new TextEncoder();
  let pgClient: Client | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const cleanup = async () => {
    if (closed) return;
    closed = true;
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
    if (pgClient) {
      const clientToClose = pgClient;
      pgClient = null;
      await clientToClose.end().catch(() => {});
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        pgClient = new Client({ connectionString: dbUrl });
        await pgClient.connect();
        await pgClient.query("LISTEN legalease_changes");

        controller.enqueue(
          encoder.encode(
            `event: connected\ndata: ${JSON.stringify({ channel: "legalease_changes", ts: new Date().toISOString() })}\n\n`
          )
        );

        pgClient.on("notification", (msg) => {
          if (closed || !msg.payload) return;
          try {
            controller.enqueue(encoder.encode(`event: change\ndata: ${msg.payload}\n\n`));
          } catch {
            void cleanup();
          }
        });

        pgClient.on("error", (err) => {
          logger.warn("realtime.stream", "PostgreSQL LISTEN connection error", {
            error: err.message,
          });
          void cleanup();
        });

        heartbeat = setInterval(() => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`: heartbeat ${Date.now()}\n\n`));
          } catch {
            void cleanup();
          }
        }, 25_000);

        request.signal.addEventListener("abort", () => {
          void cleanup();
        });
      } catch (err) {
        logger.error("realtime.stream", "Failed to initialize LISTEN/NOTIFY stream", {
          error: err instanceof Error ? err.message : String(err),
        });
        await cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
    cancel() {
      void cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
