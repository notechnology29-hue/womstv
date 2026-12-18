"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { updateAvatar } from "@/app/profile/actions";
import styles from "./Profile.module.css";

export type AvatarPreset = { id: string; label: string; image_url: string; category: string | null };

export default function AvatarPicker({ presets, currentAvatar }: { presets: AvatarPreset[]; currentAvatar: string | null }) {
  const [selected, setSelected] = useState(currentAvatar);
  const [message, setMessage] = useState<{ error?: string; success?: string }>({});
  const [pending, startTransition] = useTransition();

  if (!presets.length) return <p className={styles.empty}>No avatars are available yet.</p>;

  function choose(preset: AvatarPreset) {
    setMessage({});
    startTransition(async () => {
      const result = await updateAvatar(preset.id);
      if (result.success) setSelected(preset.image_url);
      setMessage(result);
    });
  }

  return (
    <>
      <div className={styles.avatars} aria-label="Choose an avatar">
        {presets.map((preset) => (
          <button key={preset.id} type="button" className={styles.avatar} disabled={pending}
            aria-pressed={selected === preset.image_url} onClick={() => choose(preset)}>
            <Image src={preset.image_url} alt="" width={64} height={64} unoptimized />
            <span>{preset.label}</span>
          </button>
        ))}
      </div>
      {(message.error || message.success) && (
        <p role="status" className={message.error ? styles.feedback : styles.success}>{message.error || message.success}</p>
      )}
    </>
  );
}