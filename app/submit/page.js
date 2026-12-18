import Link from "next/link";
import { redirect } from "next/navigation";
import { getUploadAccess } from "@/lib/artistProfile";
import SubmitForm from "./SubmitForm";

export const dynamic = "force-dynamic";

// Uploads are only for signed-up artists who have completed their profile.
export default async function SubmitPage() {
  const access = await getUploadAccess();

  if (access.status === "signed-out") {
    redirect("/login?next=%2Fsubmit&signup=artist");
  }
  if (access.status === "incomplete") {
    redirect("/artist?tab=profile&complete=upload");
  }
  if (access.status === "ready") {
    return <SubmitForm />;
  }

  return (
    <main className="page-shell gate-shell">
      <div className="glass-panel gate-card">
        {access.status === "not-artist" ? (
          <>
            <p className="eyebrow">Artist accounts only</p>
            <h1>Uploads are for artists</h1>
            <p>
              Your account is set up for watching. To submit your work, sign up with a separate
              artist account.
            </p>
            <Link className="primary-btn" href="/shows">Back to the catalog</Link>
          </>
        ) : (
          <>
            <h1>Something went wrong</h1>
            <p>We couldn&apos;t check your account. Please try again in a moment.</p>
            <Link className="primary-btn" href="/submit">Try again</Link>
          </>
        )}
      </div>
    </main>
  );
}
