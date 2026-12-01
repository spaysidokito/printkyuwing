import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AdminSessionStatus } from "@/lib/print-types";

export const getAdminSessionStatusFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminSessionStatus> => {
    const { getAdminConfigStatus, getAdminSessionState } =
      await import("@/lib/admin-session.server");
    const config = getAdminConfigStatus();
    if (!config.configured) {
      return { authenticated: false, configured: false, missing: config.missing };
    }
    const authenticated = await getAdminSessionState();
    return { authenticated, configured: true, missing: [] };
  },
);

export const signInAdminFn = createServerFn({ method: "POST" })
  .validator(z.object({ password: z.string().min(1, "Enter the admin password.").max(200) }))
  .handler(async ({ data }) => {
    const { signInAdmin } = await import("@/lib/admin-session.server");
    const { enforceRateLimit } = await import("@/lib/print.server");
    await enforceRateLimit("admin-signin", 15, 5 * 60 * 1000);
    return signInAdmin(data.password);
  });

export const signOutAdminFn = createServerFn({ method: "POST" }).handler(async () => {
  const { signOutAdmin } = await import("@/lib/admin-session.server");
  await signOutAdmin();
  return { ok: true };
});
