"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

// Loads AdSense on public pages only — the admin console shows no ads, so it
// shouldn't pay for downloading and running Google's ad script.
export default function AdSenseScript() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;

  return (
    <Script
      id="adsbygoogle-init"
      src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1205290759053687"
      crossOrigin="anonymous"
      strategy="afterInteractive"
    />
  );
}
