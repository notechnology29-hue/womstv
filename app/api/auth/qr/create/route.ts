import { NextRequest, NextResponse } from "next/server";
import { allowQrRequest, createQrPair, qrCookieName, sameOrigin } from "@/lib/supabase/qr-broker";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse("Forbidden", { status: 403 });
  try {
    if (!await allowQrRequest(request, "create", 10)) return new NextResponse("Too many requests", { status: 429 });
    const pair = await createQrPair();
    const response = NextResponse.json({ token: pair.token, expiresAt: pair.expiresAt }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(qrCookieName, pair.cookie, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "strict", path: "/api/auth/qr", maxAge: 180 });
    return response;
  } catch (error) {
    console.error("QR session creation failed:", error);
    return new NextResponse("QR sign-in is unavailable", { status: 503 });
  }
}