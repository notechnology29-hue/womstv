import Image from "next/image";
import Link from "next/link";
import { getCurrentUserId } from "@/lib/supabase/auth";

export default async function Navbar() {
  // Shared, per-request session check (also reused by the page being rendered).
  const user = await getCurrentUserId();

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: `
        /* Floating liquid-glass bar */
        .global-nav {
          position: sticky;
          top: 0;
          z-index: 1000;
          padding: 14px 20px 0;
          pointer-events: none;
        }

        .nav-container {
          pointer-events: auto;
          max-width: 1360px;
          margin: 0 auto;
          padding: 0 14px 0 22px;
          height: 64px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-radius: 999px;
          border: 1px solid var(--glass-border);
          background: var(--glass-fill-strong);
          -webkit-backdrop-filter: blur(26px) saturate(180%);
          backdrop-filter: blur(26px) saturate(180%);
          box-shadow: var(--glass-shadow);
        }

        .nav-brand {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 1.5rem;
          font-weight: 900;
          color: #FFFFFF;
          text-decoration: none;
          letter-spacing: -0.5px;
        }

        .nav-logo {
          border-radius: 6px;
        }

        .nav-brand span {
          color: #20D5FF; /* Cyan Blue */
        }

        .nav-links {
          display: none;
          gap: 4px;
        }

        /* Show links on desktop */
        @media (min-width: 768px) {
          .nav-links {
            display: flex;
            align-items: center;
          }
        }

        .nav-link {
          color: #AEB8C4; /* Metallic Silver */
          text-decoration: none;
          font-size: 0.92rem;
          font-weight: 600;
          padding: 8px 16px;
          border-radius: 999px;
          transition: color 0.2s, background-color 0.3s var(--ease-liquid);
        }

        .nav-link:hover {
          color: #FFFFFF;
          background-color: rgba(255, 255, 255, 0.08);
        }

        .nav-auth {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .btn-nav-login {
          background-color: rgba(255, 255, 255, 0.06);
          color: #FFFFFF;
          border: 1px solid var(--glass-border);
          padding: 8px 20px;
          border-radius: 999px;
          font-size: 0.9rem;
          font-weight: bold;
          text-decoration: none;
          transition: border-color 0.2s;
        }

        .btn-nav-login:hover {
          border-color: #FFFFFF;
        }

        .btn-nav-dashboard {
          background: linear-gradient(180deg, #5fe3ff 0%, #20D5FF 55%, #12b4e0 100%);
          color: #03121c;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 8px 24px -8px rgba(32, 213, 255, 0.7);
          padding: 8px 20px;
          border-radius: 999px;
          font-size: 0.9rem;
          font-weight: bold;
          text-decoration: none;
          transition: background-color 0.2s;
        }

        .btn-nav-dashboard:hover {
          filter: brightness(1.08);
        }

        @media (max-width: 767px) {
          .global-nav {
            padding: 10px 10px 0;
          }

          .nav-container {
            min-height: 64px;
            height: auto;
            padding: 12px 16px;
            border-radius: var(--radius-lg);
            gap: 12px;
            flex-wrap: wrap;
          }

          .nav-brand {
            font-size: 1.25rem;
          }

          .nav-links {
            display: flex;
            order: 3;
            flex: 1 0 100%;
            justify-content: space-between;
            gap: 8px;
            padding-top: 4px;
          }

          .nav-link {
            padding: 8px 4px;
            font-size: 0.82rem;
          }

          .btn-nav-login,
          .btn-nav-dashboard {
            padding: 8px 12px;
            font-size: 0.78rem;
          }
        }
      `}} />

      <header className="global-nav">
        <div className="nav-container">
          {/* Logo */}
          <Link href="/" className="nav-brand">
            <Image src="/logo.png" alt="" width={32} height={32} className="nav-logo" style={{ height: "auto" }} priority />
            WOM<span>.</span>
          </Link>

          {/* Main Links */}
          <nav className="nav-links">
            <Link href="/shows" className="nav-link">Catalog</Link>
            <Link href="/live" className="nav-link">Live Hub</Link>
            <Link href="/schedule" className="nav-link">Schedule</Link>
          </nav>

          {/* Auth Button */}
          <div className="nav-auth">
            {user ? (
              <>
                <Link href="/profile" className="btn-nav-login">Profile</Link>
                <Link href="/artist" className="btn-nav-dashboard">Dashboard</Link>
              </>
            ) : (
              <Link href="/login" className="btn-nav-login">
                Login
              </Link>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
