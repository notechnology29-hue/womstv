"use server";

import { assertAdmin } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";

export async function approveShow(showId) {
  await assertAdmin();

  const admin = createAdminClient();
  const { error } = await admin.from("shows").update({ status: "published" }).eq("id", showId);

  if (error) {
    throw new Error(`Failed to approve show: ${error.message}`);
  }

  revalidatePath("/admin");
  revalidatePath("/shows");
  revalidatePath("/");
}

export async function denyShow(showId) {
  await assertAdmin();

  const admin = createAdminClient();
  const { error } = await admin.from("shows").update({ status: "denied" }).eq("id", showId).eq("status", "pending");
  if (error) throw new Error(`Failed to deny show: ${error.message}`);

  revalidatePath("/admin");
  revalidatePath("/artist");
}

export async function setFeaturedShow(showId) {
  await assertAdmin();

  const admin = createAdminClient();

  // Only touch the row(s) currently featured instead of rewriting every show.
  const { error: clearError } = await admin
    .from("shows")
    .update({ is_featured: false })
    .eq("is_featured", true)
    .neq("id", showId);

  if (clearError) {
    throw new Error(`Failed to clear existing featured show: ${clearError.message}`);
  }

  const { error: setError } = await admin.from("shows").update({ is_featured: true }).eq("id", showId);

  if (setError) {
    throw new Error(`Failed to set featured show: ${setError.message}`);
  }

  revalidatePath("/admin");
  revalidatePath("/");
}

export async function uploadPoster(showId, formData) {
  await assertAdmin();

  const file = formData.get("poster");
  if (!file || typeof file === "string" || file.size === 0) {
    throw new Error("Please choose an image file.");
  }

  const admin = createAdminClient();
  const extension = file.name.split(".").pop() || "jpg";
  const path = `${showId}-${Date.now()}.${extension}`;

  const { error: uploadError } = await admin.storage.from("posters").upload(path, file, {
    contentType: file.type,
    upsert: true,
  });

  if (uploadError) {
    throw new Error(`Failed to upload poster: ${uploadError.message}`);
  }

  const {
    data: { publicUrl },
  } = admin.storage.from("posters").getPublicUrl(path);

  const { error: updateError } = await admin.from("shows").update({ poster_url: publicUrl }).eq("id", showId);

  if (updateError) {
    throw new Error(`Failed to save poster URL: ${updateError.message}`);
  }

  revalidatePath("/admin");
  revalidatePath("/");
}
