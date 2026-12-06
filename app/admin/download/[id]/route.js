import { getAdminStatus } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(_request, { params }) {
  const { userId, isAdmin } = await getAdminStatus();
  if (!userId || !isAdmin) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await params;
  const admin = createAdminClient();
  const { data: show, error } = await admin
    .from("shows")
    .select("id, mux_playback_id")
    .eq("id", id)
    .maybeSingle();

  if (error || !show?.mux_playback_id || !/^[a-zA-Z0-9]+$/.test(show.mux_playback_id)) {
    return new Response("Video not found", { status: 404 });
  }

  try {
    for (const rendition of ["highest.mp4", "high.mp4", "medium.mp4", "low.mp4"]) {
      const url = new URL(`https://stream.mux.com/${show.mux_playback_id}/${rendition}`);
      const response = await fetch(url, { method: "HEAD", cache: "no-store" });
      if (response.ok) {
        url.searchParams.set("download", show.id);
        return Response.redirect(url, 307);
      }
    }
  } catch (error) {
    console.error("Mux download lookup failed:", error);
    return new Response("Unable to check video download. Please try again.", { status: 502 });
  }

  return new Response("The MP4 download is not available yet. Please try again later.", { status: 404 });
}