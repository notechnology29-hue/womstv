"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function safeNext(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\r\n]/.test(value)) return "/shows";
  try {
    const target = new URL(value, "https://local.invalid");
    return target.origin === "https://local.invalid" ? `${target.pathname}${target.search}` : "/shows";
  } catch {
    return "/shows";
  }
}

export async function login(formData) {
  const supabase = await createClient();

  const email = formData.get("email");
  const password = formData.get("password");

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect(safeNext(formData.get("next")));
}

export async function signup(formData) {
  const supabase = await createClient();

  const email = formData.get("email");
  const password = formData.get("password");

  const role = formData.get("role") === "artist" ? "artist" : "user";
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { role } },
  });

  if (error) {
    return { error: error.message };
  }

  if (!data.session) return { message: "Check your email to confirm your account, then sign in." };
  revalidatePath("/", "layout");
  // New artists finish their profile first; uploading is blocked until they do.
  redirect(role === "artist" ? "/artist?tab=profile&complete=upload" : safeNext(formData.get("next")));
}
