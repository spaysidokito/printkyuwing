import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

async function handleCleanupRequest(request: Request): Promise<Response> {
  const authError = await authenticateCronRequest(request);
  if (authError) return authError;

  const { runRetentionCleanup } = await import("@/lib/print.server");
  const result = await runRetentionCleanup();

  return new Response(JSON.stringify({ ok: true, ...result }), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export const Route = createFileRoute("/api/public/cleanup")({
  server: {
    handlers: {
      GET: ({ request }) => handleCleanupRequest(request),
      POST: ({ request }) => handleCleanupRequest(request),
    },
  },
});
