"use server";

import { revalidatePath } from "next/cache";
import { artistTypes } from "@/lib/constants/artistTypes";
import { getCurrentUserId } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export type ProfileActionState = { error?: string; success?: string };

export async function updateProfile(_previous: ProfileActionState, formData: FormData): Promise<ProfileActionState> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Please sign in again." };

  const displayName = String(formData.get("display_name") ?? "").trim();
  if (!displayName || displayName.length > 80) {
    return { error: "Enter a display name of up to 80 characters." };
  }

  const updates: { display_name: string; bio?: string; artist_type?: string | null } = { display_name: displayName };
  if (formData.has("bio")) {
    const bio = String(formData.get("bio") ?? "").trim();
    if (bio.length > 500) return { error: "Bio must be 500 characters or fewer." };
    updates.bio = bio;
  }
  if (formData.has("artist_type")) {
    const artistType = String(formData.get("artist_type") ?? "");
    if (artistType && !artistTypes.some((type) => type === artistType)) {
      return { error: "Choose a valid artist type." };
    }
    updates.artist_type = artistType || null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update(updates).eq("id", userId).select("id").maybeSingle();
  if (error || !data) {
    console.error("Profile update failed:", error);
    return { error: "Could not save your profile. Please try again." };
  }
  revalidatePath("/profile");
  revalidatePath("/artist");
  revalidatePath("/admin");
  return { success: "Profile saved." };
}

export async function updateAvatar(presetId: string): Promise<ProfileActionState> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Please sign in again." };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(presetId)) {
    return { error: "Choose a valid avatar." };
  }

  const supabase = await createClient();
  const { data: preset, error: presetError } = await supabase.from("avatar_presets")
    .select("image_url").eq("id", presetId).eq("is_active", true).maybeSingle();
  if (presetError || !preset) return { error: "That avatar is no longer available." };

  const { data, error } = await supabase.from("profiles")
    .update({ avatar_url: preset.image_url }).eq("id", userId).select("id").maybeSingle();
  if (error || !data) {
    console.error("Avatar update failed:", error);
    return { error: "Could not save your avatar. Please try again." };
  }
  revalidatePath("/profile");
  revalidatePath("/artist");
  revalidatePath("/admin");
  return { success: "Avatar saved." };
}