"use client";

import { useSyncExternalStore } from "react";
import QrLoginPanel from "./QrLoginPanel";

// QR sign-in is for scanning the screen with a phone, so it only makes sense
// on a desktop/laptop, detected by its mouse or trackpad (not screen width, so
// a narrow desktop window still gets it). On touch phones and tablets nothing
// renders, so no QR session is created either.
const DESKTOP_QUERY = "(hover: hover) and (pointer: fine)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const isDesktop = () => window.matchMedia(DESKTOP_QUERY).matches;
// The server can't know the device, so it renders nothing; the panel appears
// after hydration on desktops.
const serverSnapshot = () => false;

export default function DesktopQrLogin({ next }: { next: string }) {
  const desktop = useSyncExternalStore(subscribe, isDesktop, serverSnapshot);
  return desktop ? <QrLoginPanel next={next} /> : null;
}
