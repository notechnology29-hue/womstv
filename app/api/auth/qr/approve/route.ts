import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { allowQrRequest, approveQr, sameOrigin, validQrToken } from "@/lib/supabase/qr-broker";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse("Forbidden", { status: 403 });
  const userId = await getCurrentUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  try {
    const supabase = await createClient();
    const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError) throw assuranceError;
    if (assurance.nextLevel === "aal2") return new NextResponse("QR sign-in is unavailable for MFA-enabled accounts", { status: 403 });
    if (!await allowQrRequest(request, "approve", 10)) return new NextResponse("Too many requests", { status: 429 });
    const text = await request.text();
    if (text.length > 512) return new NextResponse("Payload too large", { status: 413 });
    let payload;
    try { payload = JSON.parse(text); } catch { return new NextResponse("Invalid request", { status: 400 }); }
    if (!validQrToken(payload?.token)) return new NextResponse("Invalid request", { status: 400 });
    if (!await approveQr(payload.token, userId)) return new NextResponse("QR code expired or already used", { status: 410 });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("QR approval failed:", error);
    return new NextResponse("QR sign-in is unavailable", { status: 503 });
  }
}