// ponytail: HMAC-signed cookie holding only the user id (stdlib crypto, no JWT lib).
// The user row is re-read every request; admin comes from ADMIN_EMAILS (see toUser).
import { createHmac, timingSafeEqual } from "node:crypto";
import { getCookie, setCookie, deleteCookie } from "@tanstack/react-start/server";
import { one, toUser } from "./db.server.ts";
import type { User } from "@/interfaces/userT";

const COOKIE = "kaido_session";
const MAX_AGE = 7 * 24 * 60 * 60; // seconds
const prod = process.env.NODE_ENV === "production";
const SECRET = process.env.SESSION_SECRET ?? (prod ? "" : "dev-only-session-secret");
if (!SECRET) throw new Error("SESSION_SECRET must be set in production");

const sign = (v: string) => createHmac("sha256", SECRET).update(v).digest("base64url");

export function encodeSession(userId: number, now = Date.now()) {
  const v = `${userId}.${now + MAX_AGE * 1000}`;
  return `${v}.${sign(v)}`;
}

export function decodeSession(raw: string | undefined, now = Date.now()): number | null {
  if (!raw) return null;
  const i = raw.lastIndexOf(".");
  const v = raw.slice(0, i);
  const a = Buffer.from(raw.slice(i + 1));
  const b = Buffer.from(sign(v));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const [id, exp] = v.split(".").map(Number);
  return exp > now ? id : null;
}

export function startSession(userId: number) {
  setCookie(COOKIE, encodeSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: prod,
    path: "/",
    maxAge: MAX_AGE,
  });
}

export function endSession() {
  deleteCookie(COOKIE, { path: "/" });
}

export async function currentUser(): Promise<User | null> {
  const id = decodeSession(getCookie(COOKIE));
  if (!id) return null;
  const row = await one(`SELECT * FROM "user" WHERE id = ?`, id);
  return row ? toUser(row) : null;
}

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (!user.admin) throw new Error("Forbidden");
  return user;
}
