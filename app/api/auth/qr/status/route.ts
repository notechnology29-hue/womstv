import { NextRequest, NextResponse } from "next/server";
import { allowQrRequest, qrCookieName, qrStatus } from "@/lib/supabase/qr-broker";

export async function GET(request: NextRequest) {
  try {
    if (!await allowQrRequest(request, "status", 90)) return new NextResponse("Too many requests", { status: 429 });
    const status = await qrStatus(request.cookies.get(qrCookieName)?.value);
    if (!status) return new NextResponse("QR session not found", { status: 404 });
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("QR session lookup failed:", error);
    return new NextResponse("QR sign-in is unavailable", { status: 503 });
  }
}