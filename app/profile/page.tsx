import { redirect } from "next/navigation";
import AvatarPicker from "@/components/AvatarPicker";
import ProfileForm from "@/components/ProfileForm";
import styles from "@/components/Profile.module.css";
import { signout } from "@/app/artist/dashboard/actions";
import { getCurrentUserId } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export default async function ProfilePage() {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/login?next=%2Fprofile");

  const supabase = await createClient();
  const [{ data: profile, error }, { data: presets, error: presetsError }] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_url, bio, artist_type, role").eq("id", userId).maybeSingle(),
    supabase.from("avatar_presets").select("id, label, image_url, category").eq("is_active", true).order("sort_order").order("label"),
  ]);

  if (error || !profile) {
    console.error("Profile lookup failed:", error);
    return <main className={styles.shell}><h1>Profile unavailable</h1><p className={styles.muted}>Please try again later.</p></main>;
  }

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <div><h1>Your profile</h1><span className={styles.muted}>Account role: {profile.role}</span></div>
        <form action={signout}><button className={styles.button}>Sign out</button></form>
      </header>
      <section className={styles.section}>
        <h2>Details</h2>
        <ProfileForm profile={profile} />
      </section>
      <section className={styles.section}>
        <h2>Avatar</h2>
        {presetsError ? <p className={styles.feedback}>Avatars are temporarily unavailable.</p> : <AvatarPicker presets={presets ?? []} currentAvatar={profile.avatar_url} />}
      </section>
    </main>
  );
}