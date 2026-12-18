"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Navbar.module.css";

type IconName = "home" | "catalog" | "live" | "schedule" | "user" | "studio" | "shield";
export type AccountLink = { href: string; label: string; icon: IconName };

const ICONS: Record<IconName, React.ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  catalog: <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M10 8.5v5l4-2.5z" /></>,
  live: <><circle cx="12" cy="12" r="2.5" /><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2" /></>,
  schedule: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  studio: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
  shield: <path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z" />,
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

const MAIN_LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/shows", label: "Catalog", icon: "catalog" },
  { href: "/live", label: "Live", icon: "live" },
  { href: "/schedule", label: "Schedule", icon: "schedule" },
];

export default function NavBarClient({ account, signedIn }: { account: AccountLink; signedIn: boolean }) {
  const pathname = usePathname() ?? "/";
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  const current = (href: string) => (isActive(href) ? "page" : undefined);

  return (
    <>
      {/* Desktop: a fixed glass bar across the top. Phones: a slim brand bar. */}
      <header className={styles.topBar}>
        <div className={styles.topInner}>
          <Link href="/" className={styles.brand} aria-label="Word of Mouth home">
            <Image src="/logo.png" alt="" width={32} height={32} className={styles.logo} priority />
            <span>WOM<em>.</em></span>
          </Link>

          <nav className={styles.desktopLinks} aria-label="Main">
            {MAIN_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className={styles.desktopLink} aria-current={current(link.href)}>
                {link.label}
              </Link>
            ))}
          </nav>

          <Link href={account.href} className={signedIn ? styles.accountBtn : styles.signInBtn} aria-current={current(account.href)}>
            {account.label}
          </Link>
        </div>
      </header>

      {/* Phones: thumb-reachable tab bar pinned to the bottom of the screen. */}
      <nav className={styles.tabBar} aria-label="Main">
        {[...MAIN_LINKS, account].map((link) => (
          <Link key={link.href} href={link.href} className={styles.tab} aria-current={current(link.href)}>
            <Icon name={link.icon} />
            <span>{link.label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
