"use client";

import { useEffect, type RefObject } from "react";

export function usePlaybackTelemetry(playerRef: RefObject<HTMLElement | null>, showId?: string) {
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !showId) return;

    let sessionId: string | null = null;
    let startedAt: number | null = null;
    let accumulated = 0;

    function send(eventType: "play" | "heartbeat" | "ended", watchSeconds: number, beacon = false) {
      if (!sessionId) return;
      const body = JSON.stringify({ showId, sessionId, eventType, watchSeconds });
      if (beacon && navigator.sendBeacon?.("/api/analytics/event", new Blob([body], { type: "application/json" }))) return;
      void fetch("/api/analytics/event", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    }

    function accrue() {
      if (startedAt !== null) {
        accumulated += Math.max(0, performance.now() - startedAt) / 1000;
        startedAt = performance.now();
      }
    }

    function flush(eventType: "heartbeat" | "ended" = "heartbeat", beacon = false) {
      accrue();
      let seconds = Math.floor(accumulated);
      accumulated -= seconds;
      while (seconds > 30) {
        send("heartbeat", 30, beacon);
        seconds -= 30;
      }
      if (seconds > 0 || eventType === "ended") send(eventType, seconds, beacon);
    }

    function onPlay() {
      if (!sessionId) {
        sessionId = crypto.randomUUID();
        send("play", 0);
      }
    }
    function onPlaying() {
      if (startedAt === null) startedAt = performance.now();
    }
    function onPause() {
      flush();
      startedAt = null;
    }
    function onEnded() {
      flush("ended");
      startedAt = null;
      accumulated = 0;
      sessionId = null;
    }
    function onPageHide() {
      flush("heartbeat", true);
      startedAt = null;
    }

    player.addEventListener("play", onPlay);
    player.addEventListener("playing", onPlaying);
    player.addEventListener("pause", onPause);
    player.addEventListener("waiting", onPause);
    player.addEventListener("seeking", onPause);
    player.addEventListener("ended", onEnded);
    window.addEventListener("pagehide", onPageHide);
    const timer = window.setInterval(() => { if (startedAt !== null) flush(); }, 20000);

    return () => {
      onPageHide();
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onPageHide);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("playing", onPlaying);
      player.removeEventListener("pause", onPause);
      player.removeEventListener("waiting", onPause);
      player.removeEventListener("seeking", onPause);
      player.removeEventListener("ended", onEnded);
    };
  }, [playerRef, showId]);
}