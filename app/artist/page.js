import Link from "next/link";
import { redirect } from "next/navigation";
import AnalyticsPanel from "@/components/AnalyticsPanel";
import AvatarPicker from "@/components/AvatarPicker";
import ProfileForm from "@/components/ProfileForm";
import styles from "@/components/Dashboard.module.css";
import profileStyles from "@/components/Profile.module.css";
import { getCurrentUserId } from "@/lib/supabase/auth";
import { missingArtistFields } from "@/lib/artistProfile";
import { createClient } from "@/lib/supabase/server";

const tabs = [{ id: "videos", label: "My videos" }, { id: "analytics", label: "Analytics" }, { id: "profile", label: "Profile" }];

function showStatus(show) {
  if (show.status === "denied") return "Denied";
  if (!show.mux_playback_id) return "Processing";
  return show.status === "published" ? "Published" : "Pending review";
}

export default async function ArtistPage({ searchParams }) {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/login?next=%2Fartist");
  const params = (await searchParams) ?? {};
  const requested = params.tab;
  const tab = tabs.some((item) => item.id === requested) ? requested : "videos";
  const fromUpload = params.complete === "upload";
  const supabase = await createClient();

  const [profileResult, showsResult, metricsResult, dailyResult, summaryResult, presetsResult] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_url, bio, artist_type, role").eq("id", userId).maybeSingle(),
    tab === "videos" ? supabase.from("shows").select("id, title, status, mux_playback_id, created_at").eq("artist_id", userId).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    tab !== "profile" ? supabase.rpc("wom_video_metrics", { p_artist_id: userId }) : Promise.resolve({ data: [], error: null }),
    tab === "analytics" ? supabase.rpc("wom_daily_views", { p_artist_id: userId }) : Promise.resolve({ data: [], error: null }),
    tab === "analytics" ? supabase.rpc("wom_analytics_summary", { p_artist_id: userId }) : Promise.resolve({ data: [], error: null }),
    tab === "profile" ? supabase.from("avatar_presets").select("id, label, image_url, category").eq("is_active", true).order("sort_order").order("label") : Promise.resolve({ data: [], error: null }),
  ]);

  const profile = profileResult.data;
  if (!profile || profileResult.error) {
    console.error("Artist profile lookup failed:", profileResult.error);
    return <main className={styles.shell}><h1>Artist dashboard unavailable</h1><p className={styles.muted}>Please try again later.</p></main>;
  }
  if (profile.role !== "artist" && profile.role !== "admin") {
    return <main className={styles.shell}><h1>Artist dashboard</h1><p className={styles.muted}>An artist account is required to manage submissions.</p><Link className={styles.link} href="/profile">Your profile</Link></main>;
  }

  // Artists must finish their profile before they can upload (admins are exempt).
  const missing = profile.role === "admin" ? [] : missingArtistFields(profile);
  const profileComplete = missing.length === 0;

  const metrics = metricsResult.data ?? [];
  const metricByShow = new Map(metrics.map((item) => [item.show_id, item]));
  const analyticsError = metricsResult.error || dailyResult.error || summaryResult.error;

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <div><h1>Artist dashboard</h1><span className={styles.muted}>{profile.display_name || "Your creative work"}</span></div>
        {profileComplete
          ? <Link className={styles.button} href="/submit">Upload video</Link>
          : <Link className={styles.button} href="/artist?tab=profile">Complete profile to upload</Link>}
      </header>
      <nav className={styles.tabs} aria-label="Artist dashboard">
        {tabs.map((item) => <Link key={item.id} className={styles.tab} aria-current={tab === item.id ? "page" : undefined} href={`/artist?tab=${item.id}`}>{item.label}</Link>)}
      </nav>
      {tab === "videos" && (
        <section className={styles.section}>
          <h2>My videos</h2>
          {showsResult.error ? <p className={styles.empty}>Videos are temporarily unavailable.</p> : (showsResult.data ?? []).length === 0 ? <p className={styles.empty}>No videos submitted yet.</p> : (
            <div className={styles.tableWrap}><table className={styles.table}>
              <thead><tr><th>Title</th><th>Status</th><th>Views</th><th>Watch hours</th></tr></thead>
              <tbody>{showsResult.data.map((show) => {
                const metric = metricByShow.get(show.id);
                return <tr key={show.id}><td>{show.status === "published" && show.mux_playback_id ? <Link className={styles.link} href={`/shows/${show.id}`}>{show.title}</Link> : show.title}</td><td><span className={styles.badge}>{showStatus(show)}</span></td><td>{metricsResult.error ? "Unavailable" : Number(metric?.views ?? 0).toLocaleString()}</td><td>{metricsResult.error ? "Unavailable" : (Number(metric?.watch_seconds ?? 0) / 3600).toFixed(1)}</td></tr>;
              })}</tbody>
            </table></div>
          )}
        </section>
      )}
      {tab === "analytics" && (analyticsError ? <p className={styles.empty}>Analytics are temporarily unavailable.</p> : <AnalyticsPanel metrics={metrics} daily={dailyResult.data ?? []} uniqueViewers={summaryResult.data?.[0]?.unique_viewers ?? 0} />)}
      {tab === "profile" && <>
        {!profileComplete && (
          <p role="status" className={styles.notice}>
            {fromUpload ? "Before you upload, finish your artist profile. " : "Your profile is incomplete. "}
            Still needed: {missing.join(", ")}.
          </p>
        )}
        {profileComplete && fromUpload && (
          <p role="status" className={styles.notice}>
            Your profile is complete. <Link className={styles.link} href="/submit">Continue to upload &rarr;</Link>
          </p>
        )}
        <section className={profileStyles.section}><h2>Artist details</h2><ProfileForm profile={profile} artist /></section>
        <section className={profileStyles.section}><h2>Avatar</h2>{presetsResult.error ? <p className={profileStyles.feedback}>Avatars are temporarily unavailable.</p> : <AvatarPicker presets={presetsResult.data ?? []} currentAvatar={profile.avatar_url} />}</section>
      </>}
    </main>
  );
}
