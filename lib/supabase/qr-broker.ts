import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";

const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const qrCookieName = "wom_qr_pair";

function broker() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("QR broker is not configured");
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function validQrToken(token: unknown): token is string {
  return typeof token === "string" && tokenPattern.test(token);
}

export function sameOrigin(request: NextRequest) {
  return request.headers.get("origin") === request.nextUrl.origin;
}

export async function allowQrRequest(request: NextRequest, action: string, limit: number) {
  const address = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const { data, error } = await broker().rpc("wom_qr_rate_limit", {
    p_key: digest(`${action}:${address}`), p_limit: limit, p_window_seconds: 60,
  });
  if (error) throw error;
  return data === true;
}

function desktopPair(value: string | undefined) {
  const [id, secret, ...extra] = (value ?? "").split(".");
  return !extra.length && idPattern.test(id) && validQrToken(secret) ? { id, secret } : null;
}

export async function createQrPair() {
  const token = randomBytes(32).toString("base64url");
  const secret = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 180_000).toISOString();
  const { data, error } = await broker().from("qr_login_sessions")
    .insert({ token: digest(token), exchange_code: digest(secret), expires_at: expiresAt })
    .select("id").single();
  if (error || !data) throw error ?? new Error("Could not create QR session");
  return { token, cookie: `${data.id}.${secret}`, expiresAt };
}

export async function qrStatus(cookie: string | undefined) {
  const pair = desktopPair(cookie);
  if (!pair) return null;
  const { data, error } = await broker().from("qr_login_sessions").select("status, expires_at")
    .eq("id", pair.id).eq("exchange_code", digest(pair.secret)).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { status: Date.parse(data.expires_at) <= Date.now() ? "expired" : data.status, expiresAt: data.expires_at };
}

export async function approveQr(token: string, userId: string) {
  const { data, error } = await broker().from("qr_login_sessions").update({ status: "approved", user_id: userId })
    .eq("token", digest(token)).eq("status", "pending").gt("expires_at", new Date().toISOString())
    .select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function consumeQr(cookie: string | undefined) {
  const pair = desktopPair(cookie);
  if (!pair) return null;
  const client = broker();
  const { data, error } = await client.from("qr_login_sessions").update({ status: "consumed" })
    .eq("id", pair.id).eq("exchange_code", digest(pair.secret)).eq("status", "approved")
    .gt("expires_at", new Date().toISOString()).select("user_id").maybeSingle();
  if (error) throw error;
  if (!data?.user_id) return null;

  const { data: account, error: accountError } = await client.auth.admin.getUserById(data.user_id);
  if (accountError || !account.user?.email) throw accountError ?? new Error("Account has no email");
  const { data: factors, error: factorsError } = await client.auth.admin.mfa.listFactors({ userId: data.user_id });
  if (factorsError || !factors || factors.factors.some((factor) => factor.status === "verified")) {
    throw factorsError ?? new Error("QR sign-in is unavailable for MFA-enabled accounts");
  }
  const { data: link, error: linkError } = await client.auth.admin.generateLink({ type: "magiclink", email: account.user.email });
  if (linkError || !link?.properties?.hashed_token || link.user?.id !== data.user_id) {
    throw linkError ?? new Error("Could not create a sign-in token");
  }
  return link.properties.hashed_token;
}