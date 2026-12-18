"use client";

import { useActionState, useState } from "react";
import { updateProfile } from "@/app/profile/actions";
import { artistTypes } from "@/lib/constants/artistTypes";
import styles from "./Profile.module.css";

type Profile = { display_name: string | null; bio: string | null; artist_type: string | null };

export default function ProfileForm({ profile, artist = false }: { profile: Profile; artist?: boolean }) {
  const [state, action, pending] = useActionState(updateProfile, {});
  const [bio, setBio] = useState(profile.bio ?? "");

  return (
    <form className={styles.form} action={action}>
      <label className={styles.field}>
        Display name
        <input className={styles.input} name="display_name" defaultValue={profile.display_name ?? ""} maxLength={80} required />
      </label>
      {artist && (
        <>
          <label className={styles.field}>
            Artist type
            <select className={styles.input} name="artist_type" defaultValue={profile.artist_type ?? ""} required>
              <option value="">Select a type</option>
              {artistTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            Bio <span className={styles.muted}>{bio.length}/500</span>
            <textarea className={`${styles.input} ${styles.textarea}`} name="bio" value={bio}
              onChange={(event) => setBio(event.target.value)} maxLength={500} required />
          </label>
        </>
      )}
      {(state.error || state.success) && <p role="status" className={state.error ? styles.feedback : styles.success}>{state.error || state.success}</p>}
      <button className={styles.button} type="submit" disabled={pending}>{pending ? "Saving..." : "Save profile"}</button>
    </form>
  );
}