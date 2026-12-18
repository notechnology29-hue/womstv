import { getCurrentUserId } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

type ArtistProfile = {
  role: string | null;
  display_name: string | null;
  artist_type: string | null;
  bio: string | null;
};

// Fields an artist must fill in before they can upload. Avatars are optional
// because the preset library may be empty.
const REQUIRED_FIELDS: { key: "display_name" | "artist_type" | "bio"; label: string }[] = [
  { key: "display_name", label: "display name" },
  { key: "artist_type", label: "artist type" },
  { key: "bio", label: "bio" },
];

export function missingArtistFields(profile: Partial<ArtistProfile> | null | undefined): string[] {
  return REQUIRED_FIELDS.filter(({ key }) => !String(profile?.[key] ?? "").trim()).map(({ label }) => label);
}

export type UploadAccess =
  | { status: "signed-out" }
  | { status: "not-artist" }
  | { status: "incomplete"; missing: string[] }
  | { status: "ready"; userId: string }
  | { status: "error" };

// Single source of truth for "may this visitor upload?", used by both the
// /submit page and the upload server action so the rule can't be bypassed.
export async function getUploadAccess(): Promise<UploadAccess> {
  const userId = await getCurrentUserId();
  if (!userId) return { status: "signed-out" };

  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, display_name, artist_type, bio")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("Upload access lookup failed:", error.message);
    return { status: "error" };
  }
  if (!profile || (profile.role !== "artist" && profile.role !== "admin")) return { status: "not-artist" };
  if (profile.role === "admin") return { status: "ready", userId };

  const missing = missingArtistFields(profile);
  return missing.length ? { status: "incomplete", missing } : { status: "ready", userId };
}
