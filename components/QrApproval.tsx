"use client";

import { useState } from "react";
import styles from "./Profile.module.css";

export default function QrApproval({ token }: { token: string }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [approved, setApproved] = useState(false);

  async function approve() {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/qr/approve", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
      });
      if (response.status === 403) {
        setMessage("QR sign-in is unavailable for accounts with multi-factor authentication. Sign in directly on the screen.");
        return;
      }
      if (!response.ok) throw new Error("Approval failed");
      setApproved(true);
      setMessage("Sign-in approved. Return to your screen.");
    } catch {
      setMessage("Unable to approve. The QR code may have expired or already been used.");
    } finally {
      setPending(false);
    }
  }

  return <>
    <button className={styles.button} type="button" onClick={approve} disabled={pending || approved}>
      {pending ? "Approving..." : "Approve sign-in on screen"}
    </button>
    {message && <p role="status" className={approved ? styles.success : styles.feedback}>{message}</p>}
  </>;
}