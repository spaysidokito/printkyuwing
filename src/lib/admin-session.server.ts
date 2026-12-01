import { createHash, timingSafeEqual } from "node:crypto";
import { useSession } from "@tanstack/react-start/server";

interface AdminSession {
  authenticated?: boolean;
}

function getSessionConfig() {
  const secret = process.env["SESSION_SECRET"];
  if (!secret || secret.length < 32) throw new Error("Admin session signing is not configured.");
  return {
    password: secret,
    name: "printqueue-admin",
    maxAge: 60 * 60 * 24 * 7,
    cookie: {
      httpOnly: true,
      secure: process.env["NODE_ENV"] === "production",
      sameSite: "lax" as const,
      path: "/",
    },
  };
}

export function getAdminConfigStatus(): { configured: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!process.env["SUPABASE_SERVICE_ROLE_KEY"]) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  const secret = process.env["SESSION_SECRET"];
  if (!secret || secret.length < 32) missing.push("SESSION_SECRET (32+ chars)");
  if (!process.env["ADMIN_PASSWORD"]) missing.push("ADMIN_PASSWORD");
  return { configured: missing.length === 0, missing };
}

function matchesPassword(input: string, expected: string): boolean {
  const inputDigest = createHash("sha256").update(input, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(inputDigest, expectedDigest);
}

export async function getAdminSessionState(): Promise<boolean> {
  if (!getAdminConfigStatus().configured) return false;
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const session = await useSession<AdminSession>(getSessionConfig());
  return session.data.authenticated === true;
}

export async function signInAdmin(password: string): Promise<{ ok: boolean; message?: string }> {
  const config = getAdminConfigStatus();
  if (!config.configured) {
    return { ok: false, message: `Missing server secret(s): ${config.missing.join(", ")}.` };
  }
  const expected = process.env["ADMIN_PASSWORD"]!;
  if (!matchesPassword(password, expected))
    return { ok: false, message: "That password did not match." };
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const session = await useSession<AdminSession>(getSessionConfig());
  await session.update({ authenticated: true });
  return { ok: true };
}

export async function signOutAdmin(): Promise<void> {
  if (!getAdminConfigStatus().configured) return;
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const session = await useSession<AdminSession>(getSessionConfig());
  await session.clear();
}

export async function requireAdmin(): Promise<boolean> {
  return getAdminSessionState();
}
