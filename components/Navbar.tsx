import { getAdminStatus } from "@/lib/supabase/auth";
import NavBarClient, { type AccountLink } from "./NavBarClient";

// Picks the account destination for the signed-in user's role; the client
// component renders the bars and highlights the current page.
export default async function Navbar() {
  const { userId, role } = await getAdminStatus();

  let account: AccountLink;
  if (!userId) account = { href: "/login", label: "Sign in", icon: "user" };
  else if (role === "admin") account = { href: "/admin", label: "Admin", icon: "shield" };
  else if (role === "artist") account = { href: "/artist", label: "Studio", icon: "studio" };
  else account = { href: "/profile", label: "Profile", icon: "user" };

  return <NavBarClient account={account} signedIn={Boolean(userId)} />;
}
