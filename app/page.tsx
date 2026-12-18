import Link from "next/link";
import { fetchFeaturedShows, fetchHeroShow, fetchTonightSchedule } from "@/lib/supabase";
import { generateThumbnail } from "@/lib/thumbnail";
import SiteIntro from "@/components/SiteIntro";

const localArtists = [
  { name: "Lena Hart", region: "Brooklyn, NY", tag: "Indie Folk" },
  { name: "Arlo Mendez", region: "Austin, TX", tag: "Documentary" },
  { name: "Sana River", region: "Chicago, IL", tag: "Soul" },
  { name: "Theo Vale", region: "Seattle, WA", tag: "Alt Rock" },
];

const genres = [
  "Action",
  "Comedy",
  "Drama",
  "Sci-Fi",
  "Docs",
  "Music",
  "Culture",
  "Reality",
  "Animation",
  "Mystery",
  "Family",
  "News",
];

// Shown only until an admin adds real entries via /admin/schedule.
const fallbackSchedule = [
  { time: "6:00 PM", show: "Live World Report" },
  { time: "7:15 PM", show: "Indie Spotlight" },
  { time: "8:30 PM", show: "The Studio Session" },
  { time: "9:45 PM", show: "Late Night Mix" },
];

// Always render with fresh data (it was already dynamic in practice, because
// the Supabase client opts out of fetch caching).
export const dynamic = "force-dynamic";

export default async function Home() {
  // The three lookups are independent, so run them in parallel.
  const [featuredTitles, heroShow, tonightSchedule] = await Promise.all([
    fetchFeaturedShows(),
    fetchHeroShow(),
    fetchTonightSchedule(),
  ]);
  const schedule = tonightSchedule.length > 0 ? tonightSchedule : fallbackSchedule;

  // Added query parameters for reliable, muted autoplay
  const embedUrl = "https://connecttoyourcity.com/channel/695c8f4e0630443ffb4c4ca3?autoplay=1&muted=1";

  return (
    <>
      <SiteIntro />
      <main className="page-shell">
        <section
          className="hero"
          style={
            heroShow.posterUrl
              ? { backgroundImage: `url(${heroShow.posterUrl})`, backgroundSize: "cover", backgroundPosition: "center" }
              : undefined
          }
        >
          <div className="hero-overlay" />
          <div className="hero-content">
            <p className="eyebrow">Featured Indie Premiere</p>
            <h1>{heroShow.title}</h1>
            <p className="hero-copy">{heroShow.description}</p>
            <div className="hero-actions">
              <Link href={`/shows/${heroShow.id}`} className="primary-btn">
              ▶ Watch now
            </Link>
              <Link href="/shows" className="secondary-btn">Browse catalog</Link>
            </div>
          </div>
        </section>

        <section className="content-section">
          <div className="section-heading">
            <h2>Continue Watching</h2>
            <Link href="/shows" className="see-all">See all →</Link>
          </div>
          <div className="video-row">
            {featuredTitles.map((item) => (
              <Link key={item.title} href={`/shows/${item.id}`} className="video-card">
                <div className="thumbnail" style={{ backgroundImage: `url(${generateThumbnail(item.title, item.meta)})`, backgroundSize: "cover" }} />
                <div className="card-info">
                  <h3>{item.title}</h3>
                  <p>{item.meta}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="community-panel">
          <div className="community-copy">
            <p className="eyebrow">Artist Hub</p>
            <h2>Submit your story to the next wave of creators.</h2>
            <p>
              Upload your work, review submissions, and connect with a community built
              around independent voices.
            </p>
            <Link href="/submit" className="primary-btn">Start uploading</Link>
            <p className="community-note">New artists sign up and complete a short profile before their first upload.</p>
          </div>
          <div className="ad-slot" aria-hidden="true" />
        </section>

        <section className="content-section">
          <div className="section-heading">
            <h2>Local Artist Showcase</h2>
          </div>
          <div className="video-row artist-row">
            {localArtists.map((artist) => (
              <article key={artist.name} className="video-card local-card">
                <div className="thumbnail alt-thumb">Portrait</div>
                <div className="card-info">
                  <span className="tag">{artist.tag}</span>
                  <h3>{artist.name}</h3>
                  <p>{artist.region}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="content-section">
          <div className="section-heading">
            <h2>Explore by Genre</h2>
            <Link href="/shows" className="see-all">Browse all →</Link>
          </div>
          <div className="genre-grid" role="list">
            {genres.map((genre, index) => (
              <div key={genre} role="listitem" className="genre-card" style={{ animationDelay: `${index * 60}ms` }}>
                {genre}
              </div>
            ))}
          </div>
        </section>

        <section className="live-section">
          <div className="live-player-container">
            
            <div className="live-heading">
              <span className="live-pill"><span className="live-dot" aria-hidden="true" />Live now</span>
              <h2>Word of Mouth Live</h2>
            </div>

            <div className="live-frame">
              <iframe
                src={embedUrl}
                title="Word of Mouth Live Stream"
                style={{ width: "100%", height: "100%", border: "none" }}
                allow="autoplay; fullscreen; picture-in-picture"
                loading="lazy"
                allowFullScreen
              />
            </div>
            
            <p className="live-caption">
              Streaming conversations, interviews, and local premieres.
            </p>
          </div>

          <aside className="side-stack">
            <div className="ad-slot tall" aria-hidden="true" />
            <div className="schedule-card">
              <h3>Tonight&apos;s Schedule</h3>
              <ul>
                {schedule.map((slot) => (
                  <li key={slot.time}>
                    <span>{slot.time}</span>
                    <strong>{slot.show}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </section>

        <section className="plan-section">
          <div className="plan-copy">
            <p className="eyebrow">Choose Your Plan</p>
            <h2>Watch free or go premium.</h2>
          </div>

          <div className="plan-grid">
            <div className="plan-card free-plan">
              <div className="plan-header">
                <h3>Free</h3>
                <span className="plan-price">$0</span>
              </div>
              <ul>
                <li>Ad-supported streaming</li>
                <li>Live programming access</li>
                <li>Community creator portal</li>
              </ul>
              <button className="secondary-btn">Start Watching</button>
            </div>

            <div className="plan-card premium-plan">
              <div className="plan-header">
                <h3>Premium</h3>
                <span className="plan-price">$9.99/mo</span>
              </div>
              <ul>
                <li>Ad-free viewing</li>
                <li>Offline downloads</li>
                <li>Early access to premieres</li>
              </ul>
              <button className="premium-btn premium-inverse">Go Premium</button>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-brand">
          <div className="brand-mark">Word of Mouth<span>.</span></div>
          <p>Streaming the stories and artists shaping your community.</p>
        </div>

        <div className="footer-links">
          <div>
            <h4>Explore</h4>
            <Link href="/shows">Watch</Link>
            <Link href="/shows">Shows</Link>
            <Link href="/live">Live</Link>
            <Link href="/schedule">Schedule</Link>
          </div>
          <div>
            <h4>Company</h4>
            <Link href="/about">About</Link>
            <Link href="/artist">Artist Hub</Link>
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/terms">Terms of Service</Link>
          </div>
          <div>
            <h4>Plans & Support</h4>
            <Link href="/login">Account</Link>
            <Link href="/artist/dashboard">Artist Dashboard</Link>
            <Link href="/about">Help Center</Link>
            <Link href="/about">Contact</Link>
          </div>
        </div>
      </footer>
    </>
  );
}