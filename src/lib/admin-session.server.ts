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
    cookie: { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" },
  };
}

function matchesPassword(input: string, expected: string): boolean {
  const inputDigest = createHash("sha256").update(input, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(inputDigest, expectedDigest);
}

export async function getAdminSessionState(): Promise<boolean> {
  const session = await useSession<AdminSession>(getSessionConfig());
  return session.data.authenticated === true;
}

export async function signInAdmin(password: string): Promise<{ ok: boolean; message?: string }> {
  const expected = process.env["ADMIN_PASSWORD"];
  if (!expected) return { ok: false, message: "The admin password has not been set up yet." };
  if (!matchesPassword(password, expected)) return { ok: false, message: "That password did not match." };
  const session = await useSession<AdminSession>(getSessionConfig());
  await session.update({ authenticated: true });
  return { ok: true };
}

export async function signOutAdmin(): Promise<void> {
  const session = await useSession<AdminSession>(getSessionConfig());
  await session.clear();
}

export async function requireAdmin(): Promise<boolean> {
  return getAdminSessionState();
}