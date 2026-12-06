"use server";

import { assertAdmin } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";

// Converts a 24h <input type="time"> value ("19:00") to a display string ("7:00 PM").
function formatDisplayTime(value) {
  const [hoursStr, minutesStr] = value.split(":");
  const hours = Number(hoursStr);
  const period = hours >= 12 ? "PM" : "AM";
  const displayHours = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHours}:${minutesStr} ${period}`;
}

export async function addScheduleEntry(formData) {
  await assertAdmin();

  const airDate = formData.get("air_date");
  const airTime = formData.get("air_time");
  const title = formData.get("title")?.toString().trim();
  const description = formData.get("description")?.toString().trim() || "";
  const type = formData.get("type") || "LIVE";
  const duration = Number(formData.get("duration")) || 30;

  if (!airDate || !airTime || !title) {
    throw new Error("Date, time, and title are required.");
  }

  const admin = createAdminClient();
  const { error } = await admin.from("schedule_entries").insert({
    air_date: airDate,
    air_time: formatDisplayTime(airTime),
    sort_time: `${airTime}:00`,
    title,
    description,
    type,
    duration_minutes: duration,
  });

  if (error) {
    throw new Error(`Failed to add schedule entry: ${error.message}`);
  }

  revalidatePath("/admin/schedule");
  revalidatePath("/schedule");
  revalidatePath("/");
}

export async function deleteScheduleEntry(id) {
  await assertAdmin();

  const admin = createAdminClient();
  const { error } = await admin.from("schedule_entries").delete().eq("id", id);

  if (error) {
    throw new Error(`Failed to delete schedule entry: ${error.message}`);
  }

  revalidatePath("/admin/schedule");
  revalidatePath("/schedule");
  revalidatePath("/");
}
