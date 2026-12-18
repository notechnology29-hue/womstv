import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import AnalyticsPanel from "@/components/AnalyticsPanel";
import AvatarPicker from "@/components/AvatarPicker";
import ProfileForm from "@/components/ProfileForm";
import styles from "@/components/Dashboard.module.css";
import profileStyles from "@/components/Profile.module.css";
import { getAdminStatus } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import AdminQueue from "./AdminQueue";

export const dynamic = "force-dynamic";

const tabs = [{ id: "screening", label: "Screening queue" }, { id: "profiles", label: "Profiles" }, { id: "analytics", label: "Analytics" }, { id: "schedule", label: "Schedule" }, { id: "profile", label: "My profile" }];
const pageSize = 1000;

async function allRows(client, table, columns) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from(table).select(columns).order("id").range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

async function allUsers(client) {
  const users = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: pageSize });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < pageSize) return users;
  }
}

export default async function AdminDashboard({ searchParams }) {
  const { userId, isAdmin } = await getAdminStatus();
  if (!userId || !isAdmin) redirect("/admin/login");
  const params = await searchParams;
  const tab = tabs.some((item) => item.id === params?.tab) ? params.tab : "screening";
  const admin = createAdminClient();
  const supabase = await createClient();
  let content;

  if (tab === "screening") {
    const [pending, published] = await Promise.all([
      admin.from("shows").select("id, title, description, genre, created_at, mux_playback_id").eq("status", "pending").order("created_at", { ascending: false }),
      admin.from("shows").select("id, title, genre, poster_url, is_featured").eq("status", "published").order("created_at", { ascending: false }),
    ]);
    content = pending.error || published.error ? <p className={styles.empty}>The screening queue is temporarily unavailable.</p> : <AdminQueue pendingShows={pending.data ?? []} publishedShows={published.data ?? []} />;
  } else if (tab === "profiles") {
    const results = await Promise.all([
      allRows(admin, "profiles", "id, display_name, avatar_url, role, artist_type, created_at"),
      allUsers(admin), allRows(admin, "shows", "id, artist_id"),
    ]).catch((error) => {
      console.error("Admin profiles lookup failed:", error);
      return null;
    });
    if (!results) {
      content = <p className={styles.empty}>Profiles are temporarily unavailable.</p>;
    } else {
      const [profiles, users, shows] = results;
      const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));
      const showCounts = new Map();
      for (const show of shows) showCounts.set(show.artist_id, (showCounts.get(show.artist_id) ?? 0) + 1);
      const role = ["user", "artist", "admin"].includes(params?.role) ? params.role : "all";
      const search = typeof params?.q === "string" ? params.q.trim().slice(0, 100) : "";
      const accounts = users.map((user) => ({ ...user, profile: profileMap.get(user.id) }))
        .filter((user) => (role === "all" || user.profile?.role === role)
          && `${user.email ?? ""} ${user.profile?.display_name ?? ""}`.toLowerCase().includes(search.toLowerCase()));
      content = <section className={styles.section}>
        <form className={styles.filter} action="/admin">
          <input type="hidden" name="tab" value="profiles" />
          <input className={styles.input} name="q" type="search" defaultValue={search} placeholder="Search name or email" aria-label="Search name or email" />
          <select className={styles.input} name="role" defaultValue={role} aria-label="Filter by role"><option value="all">All roles</option><option value="user">Users</option><option value="artist">Artists</option><option value="admin">Admins</option></select>
          <button className={styles.button}>Filter</button>
        </form>
        {accounts.length === 0 ? <p className={styles.empty}>No matching accounts.</p> : <div className={styles.tableWrap}><table className={styles.table}>
          <thead><tr><th>Profile</th><th>Email</th><th>Role</th><th>Artist type</th><th>Videos</th><th>Joined</th></tr></thead>
          <tbody>{accounts.map((user) => <tr key={user.id}><td><div className={styles.item}>{user.profile?.avatar_url && <Image src={user.profile.avatar_url} alt="" width={40} height={40} unoptimized />}<span>{user.profile?.display_name || "Unnamed"}</span></div></td><td>{user.email || "Unavailable"}</td><td><span className={styles.badge}>{user.profile?.role || "No profile"}</span></td><td>{user.profile?.artist_type || "-"}</td><td>{showCounts.get(user.id) ?? 0}</td><td>{new Date(user.created_at).toLocaleDateString()}</td></tr>)}</tbody>
        </table></div>}
      </section>;
    }
  } else if (tab === "analytics") {
    const [metrics, daily, summary, published, profiles] = await Promise.all([
      supabase.rpc("wom_video_metrics", { p_artist_id: null }), supabase.rpc("wom_daily_views", { p_artist_id: null }),
      supabase.rpc("wom_analytics_summary", { p_artist_id: null }), admin.from("shows").select("id", { count: "exact", head: true }).eq("status", "published"),
      allRows(admin, "profiles", "id, display_name").catch(() => []),
    ]);
    if (metrics.error || daily.error || summary.error || published.error) {
      content = <p className={styles.empty}>Analytics are temporarily unavailable.</p>;
    } else {
      const names = new Map(profiles.map((profile) => [profile.id, profile.display_name || "Unnamed artist"]));
      const artists = new Map();
      const genres = new Map();
      for (const metric of metrics.data ?? []) {
        const artist = artists.get(metric.artist_id) ?? { views: 0, seconds: 0 };
        artist.views += Number(metric.views); artist.seconds += Number(metric.watch_seconds); artists.set(metric.artist_id, artist);
        const genre = metric.genre || "Uncategorized";
        genres.set(genre, (genres.get(genre) ?? 0) + Number(metric.views));
      }
      content = <><AnalyticsPanel metrics={metrics.data ?? []} daily={daily.data ?? []} uniqueViewers={summary.data?.[0]?.unique_viewers ?? 0} admin publishedCount={published.count ?? 0} />
        <div className={styles.split}>
          <section className={styles.section}><h2>Top artists</h2>{[...artists.entries()].sort((first, second) => second[1].views - first[1].views).slice(0, 10).map(([id, value]) => <div className={styles.item} key={id ?? "none"}><span className={styles.itemDetails}>{names.get(id) || "Unknown artist"}</span><span>{value.views} views / {(value.seconds / 3600).toFixed(1)} h</span></div>)}</section>
          <section className={styles.section}><h2>Views by genre</h2>{[...genres.entries()].sort((first, second) => second[1] - first[1]).map(([genre, count]) => <div className={styles.item} key={genre}><span className={styles.itemDetails}>{genre}</span><span>{count}</span></div>)}</section>
        </div></>;
    }
  } else if (tab === "schedule") {
    content = <section className={styles.section}><h2>Programming guide</h2><Link className={styles.link} href="/admin/schedule">Manage schedule</Link></section>;
  } else {
    const [profile, presets] = await Promise.all([
      supabase.from("profiles").select("display_name, avatar_url, bio, artist_type").eq("id", userId).maybeSingle(),
      supabase.from("avatar_presets").select("id, label, image_url, category").eq("is_active", true).order("sort_order").order("label"),
    ]);
    content = profile.error || !profile.data ? <p className={styles.empty}>Profile is temporarily unavailable.</p> : <>
      <section className={profileStyles.section}><h2>Details</h2><ProfileForm profile={profile.data} /></section>
      <section className={profileStyles.section}><h2>Avatar</h2>{presets.error ? <p className={profileStyles.feedback}>Avatars are temporarily unavailable.</p> : <AvatarPicker presets={presets.data ?? []} currentAvatar={profile.data.avatar_url} />}</section>
    </>;
  }

  return (
    <main className={styles.shell}>
      <header className={styles.header}><div><h1>Network admin</h1><span className={styles.muted}>Review content and manage the network.</span></div></header>
      <nav className={styles.tabs} aria-label="Admin dashboard">{tabs.map((item) => <Link key={item.id} className={styles.tab} aria-current={tab === item.id ? "page" : undefined} href={`/admin?tab=${item.id}`}>{item.label}</Link>)}</nav>
      {content}
    </main>
  );
}
