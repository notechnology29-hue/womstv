import type { Metadata } from "next";
import { redirect } from "next/navigation";
import QrApproval from "@/components/QrApproval";
import styles from "@/components/Profile.module.css";
import { getCurrentUserId } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Approve sign-in", referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function QrPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return <main className={styles.shell}><h1>Invalid QR code</h1><p className={styles.muted}>Request a new code on your screen.</p></main>;
  }
  const userId = await getCurrentUserId();
  if (!userId) redirect(`/login?${new URLSearchParams({ mode: "quick", next: `/login/qr?token=${token}` })}`);
  return <main className={styles.shell}>
    <header className={styles.header}><div><h1>Sign in on screen</h1><p className={styles.muted}>Approve only if you scanned the code on a screen you trust.</p></div></header>
    <QrApproval token={token} />
  </main>;
}