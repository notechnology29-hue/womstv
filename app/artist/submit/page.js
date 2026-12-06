import { redirect } from "next/navigation";

// The artist portal and /submit used to be two separate upload flows. /submit
// is the complete one (slug, genre, cast, MP4 downloads for admins, rollback
// on failure), so this old URL now forwards there.
export default function ArtistSubmitPage() {
  redirect("/submit");
}
