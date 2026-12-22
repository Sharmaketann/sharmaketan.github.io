"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { ThemeToggler } from "./theme-toggle";
import { MarketStatusPill } from "./market-status";
import { CommandKTrigger } from "./command-k";

import { PORTFOLIO_CONFIG } from "@/data/portfolio.config";
import { useEffect, useRef } from "react";

export function Header() {
  const rawPath   = usePathname() ?? "/";
  const pathname  = rawPath.startsWith("/blog/") ? "/blog" : rawPath;

  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const panel = menu.current;
      if (panel?.open && event.target instanceof Node && !panel.contains(event.target)) {
        panel.open = false;
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  if (rawPath === "/insurance") {
    return (
      <header className="policy-nav">
        <Link href="/insurance" className="policy-brand">
          <span className="policy-brandIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s-7-3.5-7-10V5l7-3 7 3v7c0 6.5-7 10-7 10Z"/><path d="m9 12 2 2 4-4"/></svg></span>
          <span><strong>Sharma Ketan</strong><small>Insurance engineering</small></span>
        </Link>
        <nav aria-label="Insurance portfolio" className="policy-nav-list">
          <Link href="/">Trading desk</Link>
          <a href="#case-study">Case study</a>
          <a href="#quote-demo">Carrier demo</a>
          <Link className="policy-nav-contact" href="/contact">Get in touch ↗</Link>
        </nav>
      </header>
    );
  }

  const links = PORTFOLIO_CONFIG.nav.map(({ path, name }) => (
    <Link
      key={path}
      href={path}
      aria-current={pathname === path ? "page" : undefined}
      className={cn(
        "flex min-h-[44px] items-center text-[15px] font-medium hover:text-[var(--ink-accent)]",
        pathname === path ? "text-[var(--ink-accent)] underline underline-offset-8" : "text-slate-700 dark:text-slate-200"
      )}
      onClick={() => { if (menu.current) menu.current.open = false; }}
    >
      {name}
    </Link>
  ));

  return (
    <header className="relative z-30 mb-6 border-b border-slate-200 py-3 dark:border-slate-700 sm:mb-8 sm:py-4">
      <nav aria-label="Main" className="flex items-center justify-between gap-3">
        <Link href="/" aria-label="Home" className="shrink-0" onClick={() => { if (menu.current) menu.current.open = false; }}>
          <Image src="/_static/favicons/logo-mark.png" alt="Sharma Ketan" width={236} height={160}
            className="h-9 w-auto mix-blend-multiply dark:invert dark:mix-blend-screen sm:h-11" priority />
        </Link>
        <div className="hidden items-center gap-5 md:flex xl:gap-8">{links}</div>
        <div className="flex items-center gap-3">
          <span className="hidden xl:inline-flex"><MarketStatusPill /></span>
          <CommandKTrigger />
          <ThemeToggler />
          <details key={pathname} ref={menu} className="group md:hidden"
            onBlur={(e) => {
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.currentTarget.open = false;
                e.currentTarget.querySelector("summary")?.focus();
              }
            }}>
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              Menu <span aria-hidden className="text-xl group-open:rotate-45">+</span>
            </summary>
            <div className="absolute inset-x-0 top-full grid grid-cols-2 gap-x-4 rounded-b-xl border border-slate-200 bg-white px-5 py-3 shadow-xl dark:border-slate-700 dark:bg-[#15212a]">
              {links}
              <Link href="/backtest" className="py-3 text-sm">Backtest</Link>
              <Link href="/api-docs" className="py-3 text-sm">Market API</Link>
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}
