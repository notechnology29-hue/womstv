import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { allowQrRequest, consumeQr, qrCookieName, sameOrigin } from "@/lib/supabase/qr-broker";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse("Forbidden", { status: 403 });
  try {
    if (!await allowQrRequest(request, "exchange", 10)) return new NextResponse("Too many requests", { status: 429 });
    const tokenHash = await consumeQr(request.cookies.get(qrCookieName)?.value);
    if (!tokenHash) return new NextResponse("QR code expired or already used", { status: 410 });
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    if (error) throw error;
    const response = new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    response.cookies.set(qrCookieName, "", { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "strict", path: "/api/auth/qr", maxAge: 0 });
    return response;
  } catch (error) {
    console.error("QR exchange failed:", error);
    return new NextResponse("QR sign-in is unavailable", { status: 503 });
  }
}