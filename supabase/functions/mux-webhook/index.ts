import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Mux from "npm:@mux/mux-node@15";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const muxWebhookSecret = Deno.env.get("MUX_WEBHOOK_SIGNATURE_SECRET");

const supabase = createClient(supabaseUrl, supabaseServiceKey);
const mux = new Mux();

serve(async (req: Request) => {
  // Only POST requests
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  try {
    const rawBody = await req.text();
    try {
      if (!muxWebhookSecret) throw new Error("Mux webhook secret is not configured");
      await mux.webhooks.verifySignature(rawBody, req.headers, muxWebhookSecret);
    } catch (error) {
      console.error("Webhook signature verification failed:", error);
      console.error("Invalid webhook signature");
      return new Response("Unauthorized", { status: 401 });
    }

    const body = JSON.parse(rawBody);
    const event = body.type;
    const data = body.data;

    console.log("Received Mux webhook event:", event);

    // Handle video.asset.created: correlate the temporary upload id
    // (stored as mux_asset_id at submission time) with the real asset id.
    if (event === "video.asset.created") {
      const assetId = data.id;
      const uploadId = data.upload_id;

      if (!uploadId) {
        console.log("Asset created without an upload_id, nothing to correlate");
        return new Response("Event received", { status: 200 });
      }

      const { error } = await supabase
        .from("shows")
        .update({ mux_asset_id: assetId })
        .eq("mux_asset_id", uploadId);

      if (error) {
        console.error("Failed to correlate asset id:", error);
        return new Response("Database update failed", { status: 500 });
      }

      return new Response("Webhook processed", { status: 200 });
    }

    // Handle video.asset.ready event
    if (event === "video.asset.ready") {
      const assetId = data.id;
      const uploadId = data.upload_id;
      const playbackId = data.playback_ids?.[0]?.id;

      if (!playbackId) {
        console.error("No playback ID found in asset data");
        return new Response("Missing playback ID", { status: 400 });
      }

      console.log("Asset ready:", {
        assetId,
        playbackId,
      });

      const { error } = await supabase
        .from("shows")
        .update({ mux_asset_id: assetId, mux_playback_id: playbackId })
        .in("mux_asset_id", uploadId ? [assetId, uploadId] : [assetId]);


      if (error) {
        console.error("Failed to update show record:", error);
        return new Response("Database update failed", { status: 500 });
      }

      console.log("Successfully updated show with playback ID:", playbackId);
      return new Response("Webhook processed", { status: 200 });
    }

    // Log other events for debugging
    console.log("Unhandled event type:", event);
    return new Response("Event received", { status: 200 });
  } catch (error) {
    console.error("Webhook error:", error);
    return new Response(`Error: ${error.message}`, { status: 500 });
  }
});
