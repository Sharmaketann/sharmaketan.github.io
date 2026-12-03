import type { Metadata } from "next";
import dynamic from "next/dynamic";
import "./pages.css";

/**
 * /pages — the archive as a tunnel.
 *
 * The scene is a client-only island: it is loaded with ssr:false so none of
 * three.js, GSAP or Lenis reaches the server render or the shared bundle. Every
 * other route on this site keeps paying nothing for it.
 */
const TunnelClient = dynamic(() => import("@/components/pages/tunnel-client"), {
  ssr: false,
  loading: () => (
    <div className="pg-root">
      <div className="pg-curtain" role="status">
        <span>Opening the archive…</span>
      </div>
    </div>
  ),
});

export const metadata: Metadata = {
  title: "Pages",
  description:
    "Everything written on this site, as a tunnel of paper. Scroll to fly deeper; click a page to read it.",
  // Unlisted while the reader is still being built: a page you can fly through
  // but cannot open is not something to hand a search engine. Drop this, and
  // add the route to the sitemap and the nav, once clicking a page opens it.
  robots: { index: false, follow: false },
};

export default function PagesRoute() {
  return (
    <section aria-label="Document tunnel">
      {/* The scene cannot ask for these until three.js has parsed and React has
          hydrated, which on a phone is most of a second during which the
          network sits idle. Asking for them here puts both on the wire with the
          HTML, so by the time the scene boots they are usually already in the
          cache. Keep these in step with the two fetches in tunnel-client. */}
      <link rel="preload" as="fetch" type="application/json" href="/docs.json" />
      <link rel="preload" as="image" type="image/webp" href="/atlas/atlas-0.webp" />
      <TunnelClient />
    </section>
  );
}
