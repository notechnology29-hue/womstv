import { getAdminStatus } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import Link from "next/link";
import ScheduleManager from "./ScheduleManager";

export const dynamic = "force-dynamic";

export default async function AdminSchedulePage() {
  const { userId, isAdmin } = await getAdminStatus();
  if (!userId || !isAdmin) redirect("/admin/login");

  const admin = createAdminClient();
  const { data: entries } = await admin
    .from("schedule_entries")
    .select("id, title, air_date, air_time, type, duration_minutes")
    .order("air_date", { ascending: true })
    .order("sort_time", { ascending: true });

  return (
    <main className="page-shell" style={{ paddingTop: "60px" }}>
      <div className="section-heading">
        <h2>Programming Guide Manager</h2>
        <p style={{ color: "var(--wom-metallic-silver)" }}>
          Add, review, and remove upcoming broadcasts and premieres.
        </p>
        <Link href="/admin" className="secondary-btn" style={{ display: "inline-block", marginTop: "10px" }}>
          ← Back to Admin Console
        </Link>
      </div>

      <ScheduleManager entries={entries ?? []} />
    </main>
  );
}
