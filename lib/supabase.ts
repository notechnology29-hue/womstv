import { cache } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Columns the homepage hero renders.
const SHOW_COLUMNS =
  "id, slug, title, mux_playback_id, poster_url, description, meta, tags, cast_member, director";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// This client is only ever used from Server Components, where Next.js
// patches global fetch to cache responses by default — without opting out,
// a show fetched once (e.g. while still pending) stays stale forever even
// after its status/data changes, regardless of `dynamic = "force-dynamic"`.
export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        global: {
          fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
        },
      })
    : null;

export const fallbackFeaturedShows = [
  { id: "night-signal", title: "Night Signal", meta: "Drama • 45 min", featured: true },
  { id: "the-last-echo", title: "The Last Echo", meta: "Documentary • 38 min", featured: true },
  { id: "open-frame", title: "Open Frame", meta: "Indie • 52 min", featured: true },
  { id: "city-noise", title: "City Noise", meta: "Comedy • 31 min", featured: true },
];

export const fallbackShow = {
  id: "lead-program-title",
  title: "Lead Program Title",
  muxPlaybackId: "DS00Spx1CV902MCtPj5WknGlR102V5HFkDe",
  posterUrl: null,
  description:
    "An exclusive look into the creative process of independent voices. This feature presentation takes you behind the scenes of community-driven storytelling, raw stand-up, and underground music scenes.",
  meta: "Documentary • 1h 45m • 2026",
  tags: ["Indie", "Exclusive", "Culture"],
  cast: ["Host Name", "Featured Guest 1", "Featured Guest 2"],
  director: "Word of Mouth Productions",
};

export async function fetchFeaturedShows() {
  if (!supabase) {
    return fallbackFeaturedShows;
  }

  const { data, error } = await supabase
    .from("shows")
    .select("id, title, meta, featured")
    .eq("featured", true)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(4);

  if (error) {
    console.error("Supabase featured shows lookup failed:", error.message);
    return fallbackFeaturedShows;
  }

  if (!data || data.length === 0) {
    return fallbackFeaturedShows;
  }

  return data.map((show) => ({
    id: show.id,
    title: show.title,
    meta: show.meta ?? "Original • 45 min",
    featured: true,
  }));
}

// Powers the homepage hero: the admin-picked `is_featured` show, falling
// back to the most recently published show when nothing is picked yet.
export async function fetchHeroShow() {
  if (!supabase) {
    return fallbackShow;
  }

  // One query: the featured show sorts first, otherwise the newest wins.
  const { data: row } = await supabase
    .from("shows")
    .select(SHOW_COLUMNS)
    .eq("status", "published")
    .order("is_featured", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!row) {
    return fallbackShow;
  }

  return {
    id: row.slug ?? row.id,
    title: row.title ?? fallbackShow.title,
    muxPlaybackId: row.mux_playback_id ?? fallbackShow.muxPlaybackId,
    posterUrl: row.poster_url ?? fallbackShow.posterUrl,
    description: row.description ?? fallbackShow.description,
    meta: row.meta ?? fallbackShow.meta,
    tags: Array.isArray(row.tags) ? row.tags : fallbackShow.tags,
    cast: Array.isArray(row.cast_member) ? row.cast_member : fallbackShow.cast,
    director: row.director ?? fallbackShow.director,
  };
}

// Groups entries by day label ("Today" / "Tomorrow" / weekday) for /schedule.
export async function fetchScheduleEntries() {
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("schedule_entries")
    .select("*")
    .order("air_date", { ascending: true })
    .order("sort_time", { ascending: true });

  if (error || !data || data.length === 0) {
    return [];
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const groups = new Map();
  for (const row of data) {
    const label =
      row.air_date === todayStr
        ? "Today"
        : row.air_date === tomorrowStr
        ? "Tomorrow"
        : new Date(`${row.air_date}T00:00:00`).toLocaleDateString(undefined, {
            weekday: "long",
            month: "short",
            day: "numeric",
          });

    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push({
      id: row.id,
      time: row.air_time,
      type: row.type,
      title: row.title,
      description: row.description,
      duration: row.duration_minutes,
    });
  }

  return Array.from(groups.entries()).map(([date, events]) => ({ date, events }));
}

// Powers the homepage "Tonight's Schedule" widget.
export async function fetchTonightSchedule(limit = 4) {
  if (!supabase) {
    return [];
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("schedule_entries")
    .select("air_time, title")
    .eq("air_date", todayStr)
    .order("sort_time", { ascending: true })
    .limit(limit);

  if (error || !data) {
    return [];
  }

  return data.map((row) => ({ time: row.air_time, show: row.title }));
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Placeholder ids the homepage/catalog link to when the database is empty.
const PLACEHOLDER_IDS = new Set([fallbackShow.id, ...fallbackFeaturedShows.map((show) => show.id)]);

type ShowRow = {
  id: string;
  slug: string | null;
  title: string | null;
  mux_playback_id: string | null;
  description: string | null;
  meta: string | null;
  tags: string[] | null;
  cast_member: string[] | null;
  director: string | null;
};

// Only plain, serializable fields are returned (no Date objects), since the
// result is passed from a Server Component to the client-side player.
function toWatchShow(row: ShowRow) {
  return {
    id: row.slug ?? row.id,
    databaseId: row.id,
    title: row.title ?? fallbackShow.title,
    muxPlaybackId: row.mux_playback_id ?? fallbackShow.muxPlaybackId,
    description: row.description ?? fallbackShow.description,
    meta: row.meta ?? fallbackShow.meta,
    tags: Array.isArray(row.tags) ? row.tags : fallbackShow.tags,
    cast: Array.isArray(row.cast_member) ? row.cast_member : fallbackShow.cast,
    director: row.director ?? fallbackShow.director,
  };
}

// Looks a show up by slug or UUID in a single query. Returns null for unknown
// shows so the page can 404. Wrapped in React cache() so generateMetadata and
// the page share one lookup per request instead of querying twice.
export const fetchShowById = cache(async (rawIdOrSlug: string) => {
  if (!rawIdOrSlug) return null;

  // Next.js doesn't always URL-decode dynamic route segments (e.g. slugs
  // with spaces arrive as "Wicked%20Awesome%20Comedy"), so decode explicitly
  // or the slug lookup below silently never matches.
  let idOrSlug = rawIdOrSlug;
  try {
    idOrSlug = decodeURIComponent(rawIdOrSlug);
  } catch {
    // Malformed escape sequence — use the raw value.
  }

  if (!supabase) {
    return { ...fallbackShow, id: idOrSlug };
  }

  let query = supabase
    .from("shows")
    .select("id, slug, title, mux_playback_id, description, meta, tags, cast_member, director");

  // UUIDs are safe to interpolate into an or() filter; anything else is
  // matched as a slug with a parameterised eq().
  query = UUID_PATTERN.test(idOrSlug)
    ? query.or(`slug.eq.${idOrSlug},id.eq.${idOrSlug}`)
    : query.eq("slug", idOrSlug);

  const { data, error } = await query.limit(1).maybeSingle();

  if (error) {
    console.error(`Show lookup failed for "${idOrSlug}":`, error.message);
  }

  if (data) return toWatchShow(data as ShowRow);

  // Keep the demo placeholder pages working while the catalog is empty.
  if (PLACEHOLDER_IDS.has(idOrSlug)) {
    return { ...fallbackShow, id: idOrSlug };
  }

  return null;
});
