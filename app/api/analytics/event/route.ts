import { getCurrentUserId } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return new Response("Forbidden", { status: 403 });
  const userId = await getCurrentUserId();
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (Number(request.headers.get("content-length") ?? 0) > 1024) return new Response("Payload too large", { status: 413 });

  let payload;
  try {
    const body = await request.text();
    if (body.length > 1024) return new Response("Payload too large", { status: 413 });
    payload = JSON.parse(body);
  } catch {
    return new Response("Invalid payload", { status: 400 });
  }
  const { showId, sessionId, eventType, watchSeconds } = payload ?? {};
  if (typeof showId !== "string" || !uuid.test(showId) || typeof sessionId !== "string" || !uuid.test(sessionId)
    || !["play", "heartbeat", "ended"].includes(eventType) || !Number.isInteger(watchSeconds)
    || watchSeconds < 0 || watchSeconds > 30 || (eventType === "play" && watchSeconds !== 0)) {
    return new Response("Invalid payload", { status: 400 });
  }

  const supabase = await createClient();
  const { data: show, error: showError } = await supabase.from("shows")
    .select("id, artist_id").eq("id", showId).eq("status", "published").maybeSingle();
  if (showError || !show) return new Response("Show not found", { status: 404 });

  const { error } = await supabase.from("video_playback_events").insert({
    show_id: show.id, artist_id: show.artist_id, viewer_id: userId,
    session_id: sessionId, event_type: eventType, watch_seconds: watchSeconds,
  });
  if (error) {
    console.error("Playback event insert failed:", error);
    return new Response("Unable to record playback", { status: 503 });
  }
  return new Response(null, { status: 204 });
}