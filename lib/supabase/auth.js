import { cache } from "react";
import { createClient } from "./server";

// Returns the signed-in user's id, or null. getClaims() verifies the session
// JWT's signature — locally against the project's cached public keys when
// asymmetric signing keys are enabled, otherwise via the Auth server — so it
// is safe for authorization while usually avoiding a network round trip.
// Wrapped in React cache() so the Navbar and the page share one lookup per
// request instead of each checking the session separately.
export const getCurrentUserId = cache(async () => {
  // Outside the try: cookies() throws Next's dynamic-rendering signal during
  // build, which must propagate rather than be logged as a failure.
  const supabase = await createClient();
  try {
    const { data } = await supabase.auth.getClaims();
    return data?.claims?.sub ?? null;
  } catch (error) {
    console.error("Session lookup failed:", error);
    return null;
  }
});

// Resolves the current user's role and admin status (one profiles lookup per request).
export const getAdminStatus = cache(async () => {
  const userId = await getCurrentUserId();
  if (!userId) return { userId: null, role: null, isAdmin: false };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  return { userId, role: profile?.role ?? null, isAdmin: profile?.role === "admin" };
});

// For server actions: throws instead of redirecting.
export async function assertAdmin() {
  const { userId, isAdmin } = await getAdminStatus();
  if (!userId) throw new Error("Not authenticated.");
  if (!isAdmin) throw new Error("Not authorized.");
  return userId;
}
