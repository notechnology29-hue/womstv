"use client";

import { QRCodeSVG } from "qrcode.react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./QrLoginPanel.module.css";

type Pair = { token: string; expiresAt: string };

export default function QrLoginPanel({ next }: { next: string }) {
  const router = useRouter();
  const [generation, setGeneration] = useState(0);
  const [pair, setPair] = useState<Pair | null>(null);
  const [now, setNow] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function create() {
      try {
        const response = await fetch("/api/auth/qr/create", { method: "POST", signal: controller.signal });
        if (!response.ok) throw new Error("QR sign-in is unavailable. Try again.");
        const value = await response.json();
        if (active) { setPair(value); setNow(Date.now()); setBusy(false); }
      } catch {
        if (active) { setMessage("QR sign-in is unavailable. Try again."); setBusy(false); }
      }
    }
    const timer = window.setTimeout(() => { void create(); }, 0);
    return () => { active = false; window.clearTimeout(timer); controller.abort(); };
  }, [generation]);

  useEffect(() => {
    if (!pair) return;
    let active = true;
    let checking = false;
    const timer = window.setInterval(async () => {
      const current = Date.now();
      setNow(current);
      if (current >= Date.parse(pair.expiresAt)) {
        window.clearInterval(timer);
        setMessage("This QR code has expired.");
        return;
      }
      if (checking) return;
      checking = true;
      try {
        const response = await fetch("/api/auth/qr/status", { cache: "no-store" });
        if (!response.ok) throw new Error("Status unavailable");
        const result = await response.json();
        if (!active) return;
        if (result.status === "approved") {
          window.clearInterval(timer);
          setBusy(true);
          const exchange = await fetch("/api/auth/qr/exchange", { method: "POST" });
          if (!exchange.ok) throw new Error("Exchange failed");
          const destination = new URL(next, window.location.origin);
          router.replace(destination.origin === window.location.origin && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? `${destination.pathname}${destination.search}` : "/shows");
          router.refresh();
        } else if (result.status === "expired" || result.status === "consumed") {
          window.clearInterval(timer);
          setMessage("This QR code has expired.");
        }
      } catch {
        if (active) { window.clearInterval(timer); setMessage("QR sign-in is unavailable. Try again."); setBusy(false); }
      } finally {
        checking = false;
      }
    }, 2000);
    return () => { active = false; window.clearInterval(timer); };
  }, [pair, next, router]);

  let url = "";
  if (pair && typeof window !== "undefined") {
    try {
      const target = new URL("/login/qr", process.env.NEXT_PUBLIC_APP_URL || window.location.origin);
      target.searchParams.set("token", pair.token);
      url = target.toString();
    } catch {
      const target = new URL("/login/qr", window.location.origin);
      target.searchParams.set("token", pair.token);
      url = target.toString();
    }
  }
  const remaining = pair ? Math.max(0, Math.ceil((Date.parse(pair.expiresAt) - now) / 1000)) : 0;

  function refresh() {
    setPair(null);
    setMessage("");
    setBusy(true);
    setGeneration((value) => value + 1);
  }

  return (
    <section className={styles.panel} aria-labelledby="qr-title">
      <h2 id="qr-title">Scan QR code to sign in</h2>
      {url && remaining > 0 && !message && <div className={styles.code}><QRCodeSVG value={url} size={216} title="Sign-in QR code" /></div>}
      {pair && !message && <p aria-live="polite">Expires in {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</p>}
      {message && <p className={styles.error} role="status">{message}</p>}
      <button className={styles.button} type="button" onClick={refresh} disabled={busy}>{busy ? "Preparing..." : "Refresh QR code"}</button>
    </section>
  );
}