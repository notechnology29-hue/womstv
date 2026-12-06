import { getAdminStatus } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import Link from "next/link";
import AdminQueue from "./AdminQueue";

export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  const { userId, isAdmin } = await getAdminStatus();
  if (!userId || !isAdmin) redirect("/admin/login"); // Non-admins go back to the admin login, not the homepage

  // Fetch both queues in parallel with the service-role client — admins need
  // to see every creator's pending/published rows, not just their own (RLS
  // only exposes published shows + a user's own rows to the authenticated
  // client). Only the columns AdminQueue renders are selected.
  const admin = createAdminClient();

  const [{ data: pendingShows }, { data: publishedShows }] = await Promise.all([
    admin
      .from("shows")
      .select("id, title, description, genre, created_at, mux_playback_id")
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    admin
      .from("shows")
      .select("id, title, genre, poster_url, is_featured")
      .eq("status", "published")
      .order("created_at", { ascending: false }),
  ]);

  return (
    <main className="page-shell" style={{ paddingTop: "60px" }}>
      <div className="section-heading">
        <h2>Network Admin Console</h2>
        <p style={{ color: "var(--wom-metallic-silver)" }}>
          Review pending artist uploads and control which show leads the homepage.
        </p>
        <Link href="/admin/schedule" className="secondary-btn" style={{ display: "inline-block", marginTop: "10px" }}>
          📅 Manage Programming Guide
        </Link>
      </div>

      <AdminQueue pendingShows={pendingShows ?? []} publishedShows={publishedShows ?? []} />
    </main>
  );
}
