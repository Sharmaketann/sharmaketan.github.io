import "./global.css";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/react";
import type { Metadata } from "next";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/theme-provider";
import { Header } from "@/components/header";
import { TickerTape } from "@/components/ticker-tape";
import { SiteBackdrop } from "@/components/site-backdrop";
import { Footer } from "@/components/footer";
import { TailwindIndicator } from "@/components/tailwind-indicator";
import { Space_Grotesk, Caveat, Architects_Daughter } from "next/font/google";
import { siteMetadata } from "@/data/siteMetadata";
import Head from "./head";
import { GoogleAnalytics } from "@next/third-parties/google";
import { ENV } from "@/lib/env";
import { headers } from "next/headers";
import { ThemeToggler } from "@/components/theme-toggle";
import { PORTFOLIO_CONFIG } from "@/data/portfolio.config";
import { allBlogs } from "contentlayer/generated";
import { CommandK } from "@/components/command-k";
import { CareerClockProvider } from "@/components/career-clock";

const space_grotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-space-grotesk",
});

// Handwriting, used only by the diagrams inside a couple of posts. Declared
// here so the CSS variable exists site-wide; the font file itself is not
// fetched until something actually renders with it, so every other page
// pays a few bytes of @font-face CSS and nothing else.
const caveat = Caveat({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-caveat",
});

// A second hand, squarer and more draughtsman-like than Caveat. The system
// design post is drawn as a blueprint, and an architect's lettering is the
// right voice for it. Same deal as above: variable only, so the file is not
// fetched on pages that never label a diagram.
const architectsDaughter = Architects_Daughter({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-architects-daughter",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteMetadata.siteUrl),
  title: {
    default: siteMetadata.title,
    template: `%s | ${siteMetadata.title}`,
  },
  description: siteMetadata.description,
  keywords: [...siteMetadata.keywords],
  authors: [{ name: siteMetadata.author, url: siteMetadata.siteUrl }],
  creator: siteMetadata.author,
  openGraph: {
    title: siteMetadata.title,
    description: siteMetadata.description,
    url: siteMetadata.siteUrl,
    siteName: siteMetadata.title,
    images: [
      {
        url: siteMetadata.socialBanner,
        width: 1200,
        height: 630,
        alt: siteMetadata.title,
      },
    ],
    locale: "en_US",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  twitter: {
    title: siteMetadata.title,
    description: siteMetadata.description,
    card: "summary_large_image",
    images: [siteMetadata.socialBanner],
    creator: siteMetadata.xHandle,
  },
  alternates: {
    canonical: siteMetadata.siteUrl,
    types: {
      "application/rss+xml": `${siteMetadata.siteUrl}/feed.xml`,
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const host = headers().get("host") ?? "";
  const isBlogSubdomain = host === "blog.sharmaketann.in" || host.startsWith("blog.sharmaketann.in:");
  const isCvSubdomain = host === "cv.sharmaketann.in" || host.startsWith("cv.sharmaketann.in:");

  const downloadUrl = PORTFOLIO_CONFIG.resume;

  // Read here, in the server component, so the palette ships a plain array
  // instead of pulling contentlayer into the client bundle.
  const paletteDocs = allBlogs
    .filter((b) => !b.draft)
    .sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt))
    .map((b) => ({ title: b.title, slug: b.slug }));

  return (
    <html lang="en" suppressHydrationWarning>
      <Head />
      {/* body is full width and does the horizontal clipping; the max-w-5xl
          cap sits on <main> instead. Both halves of that matter:

          - It has to keep clipping. The ticker breaks out to 100vw, which is
            wider than the document by the scrollbar, and without a clip here
            that overhang scrolls the page sideways by ~8px. html's own clip
            does not stop it.
          - It cannot also be the 1024px box. The hanging pass is positioned
            out into the page margin on purpose, and a clip on a 1024px body
            sheared it off mid-card at the column edge. overflow-clip-margin
            is not a way out: it suppresses the scroll but does not widen the
            clip region. */}
      <body
        className={cn(
          "min-h-screen overflow-x-clip antialiased bg-white text-gray-900 dark:bg-zinc-950 dark:text-gray-100",
          space_grotesk.className,
          caveat.variable,
          architectsDaughter.variable,
        )}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {isBlogSubdomain ? (
            <main className="max-w-5xl mx-4 px-2 md:px-0 lg:mx-auto flex flex-col min-h-screen">
              <header className="py-6 mb-8 border-b border-gray-100 dark:border-zinc-800">
                <nav className="flex items-center justify-between">
                  <a
                    href="https://sharmaketann.in"
                    className="text-sm text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
                  >
                    ← sharmaketann.in
                  </a>
                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100 tracking-wide">
                    Writing
                  </span>
                  <ThemeToggler />
                </nav>
              </header>
              {children}
              <SpeedInsights />
              <Analytics />
              <footer className="mt-auto pt-6 pb-5 border-t border-gray-100 dark:border-zinc-800">
                <p className="text-center text-xs text-gray-400 dark:text-gray-600">
                  © {new Date().getFullYear()} Sharma Ketan
                </p>
              </footer>
            </main>
          ) : isCvSubdomain ? (
            <main className="max-w-5xl mx-4 px-2 md:px-0 lg:mx-auto flex flex-col min-h-screen">
              <header className="py-6 mb-6 border-b border-gray-100 dark:border-zinc-800">
                <nav className="flex items-center justify-between">
                  <a
                    href="https://sharmaketann.in"
                    className="text-sm text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
                  >
                    ← sharmaketann.in
                  </a>
                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100 tracking-wide">
                    Resume
                  </span>
                  <a
                    href={downloadUrl}
                    download={PORTFOLIO_CONFIG.resumeFileName}
                    className="flex items-center gap-1.5 text-xs px-3.5 py-1.5 rounded-lg border transition-colors duration-200
                               border-gray-200 dark:border-zinc-700
                               text-gray-700 dark:text-gray-300
                               hover:border-[#c08a3e] hover:text-[#c08a3e]
                               dark:hover:border-[#c08a3e] dark:hover:text-[#c08a3e]"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                    Download PDF
                  </a>
                </nav>
              </header>
              {children}
              <SpeedInsights />
              <Analytics />
            </main>
          ) : (
            <>
              <div data-trading-chrome><SiteBackdrop /></div>
              {/* lg:px-6 is load bearing. Up to md the gutter comes from
                  mx-4, and past ~1040px from max-w-7xl leaving auto margins —
                  but at exactly lg, mx-auto cancels mx-4 and nothing replaces
                  it, so the text ran edge to edge. 1024 CSS px is where a 1280
                  laptop at 125% scaling lands. */}
              <main className="relative z-10 max-w-7xl mx-4 px-2 md:px-0 lg:mx-auto lg:px-6 flex flex-col justify-between min-h-screen">
                <div data-trading-chrome className="relative left-1/2 -translate-x-1/2 w-screen">
                  <TickerTape />
                </div>
                <Header />
                <CareerClockProvider asOf={new Date().toISOString()}>
                  {children}
                </CareerClockProvider>
                <SpeedInsights />
                <Analytics />
                <Footer />
                <CommandK docs={paletteDocs} />
              </main>
            </>
          )}
          <TailwindIndicator />
        </ThemeProvider>
        <GoogleAnalytics gaId={ENV.GOOGLE_ANALYTICS_ID} />
      </body>
    </html>
  );
}
