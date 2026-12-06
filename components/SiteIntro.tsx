"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const introKey = "wom-intro-seen";

function shouldShowIntro() {
  try {
    return !sessionStorage.getItem(introKey) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function rememberIntro() {
  try {
    sessionStorage.setItem(introKey, "1");
  } catch {}
}

function subscribe() {
  return () => {};
}

export default function SiteIntro() {
  const shouldPlay = useSyncExternalStore(subscribe, shouldShowIntro, () => false);
  const [finished, setFinished] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!shouldPlay || finished) return;

    let active = true;
    const finish = () => {
      if (!active) return;
      rememberIntro();
      setFinished(true);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
    };

    window.addEventListener("keydown", handleKeyDown);
    videoRef.current?.play().catch(finish);
    const timeout = window.setTimeout(finish, 15000);

    return () => {
      active = false;
      window.removeEventListener("keydown", handleKeyDown);
      window.clearTimeout(timeout);
    };
  }, [shouldPlay, finished]);

  if (!shouldPlay || finished) return null;

  const dismiss = () => {
    rememberIntro();
    setFinished(true);
  };

  return (
    <div className="site-intro" role="img" aria-label="Word of Mouth intro">
      <video
        ref={videoRef}
        className="site-intro-video"
        src="/wom-intro.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={dismiss}
        onError={dismiss}
      />
    </div>
  );
}