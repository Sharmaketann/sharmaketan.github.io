"use client";

import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

type Transition = { finished: Promise<void>; skipTransition: () => void };
type RippleDocument = Document & {
  startViewTransition?: (update: () => Promise<void>) => Transition;
};
type Pending = { pathname: string; finish: () => void };

function ModeIcon({ mode }: { mode: "trading" | "insurance" }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {mode === "trading" ? (
        <><path d="M6 3v5m0 7v5m6-18v5m0 6v5m6-13v5m0 7v4"/><rect x="4" y="8" width="4" height="7" rx="1"/><rect x="10" y="7" width="4" height="6" rx="1"/><rect x="16" y="10" width="4" height="7" rx="1"/></>
      ) : (
        <><path d="M12 22s7-3.5 7-10V5l-7-3-7 3v7c0 6.5 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/></>
      )}
    </svg>
  );
}

export function PortfolioModeSwitch() {
  const path = usePathname();
  const router = useRouter();
  const insurance = path === "/insurance" || path.startsWith("/insurance/");
  const pending = useRef<Pending | null>(null);
  const running = useRef(false);

  useLayoutEffect(() => {
    const next = pending.current;
    if (next?.pathname === path) {
      window.scrollTo(0, 0);
      next.finish();
    }
  }, [path]);

  function activate(event: MouseEvent<HTMLAnchorElement>, destination: string, current: boolean) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (current && path === destination) {
      event.preventDefault();
      return;
    }
    if (running.current) {
      event.preventDefault();
      return;
    }
    const view = document as RippleDocument;
    if (!view.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const root = document.documentElement;
    root.style.setProperty("--mode-ripple-x", `${x}px`);
    root.style.setProperty("--mode-ripple-y", `${y}px`);
    root.style.setProperty("--mode-ripple-radius", `${Math.ceil(radius)}px`);
    root.classList.add("portfolio-mode-transition");
    running.current = true;

    function reset() {
      pending.current?.finish();
      pending.current = null;
      running.current = false;
      root.classList.remove("portfolio-mode-transition");
      for (const prop of ["--mode-ripple-x", "--mode-ripple-y", "--mode-ripple-radius"]) root.style.removeProperty(prop);
    }

    let transition: Transition;
    try {
      transition = view.startViewTransition(() => new Promise<void>((resolve) => {
        const timeout = window.setTimeout(() => {
          pending.current?.finish();
          transition.skipTransition();
        }, 3000);
        pending.current = {
          pathname: destination,
          finish: () => { window.clearTimeout(timeout); pending.current = null; resolve(); },
        };
        router.push(destination, { scroll: false });
      }));
    } catch {
      reset();
      router.push(destination);
      return;
    }
    void transition.finished.then(reset, reset);
  }

  const option = (mode: "trading" | "insurance", href: string, label: ReactNode, current: boolean) => (
    <Link href={href} aria-current={current ? "page" : undefined} className="portfolio-mode-option"
      onClick={(event) => activate(event, href, current)}>
      <ModeIcon mode={mode} />
      {label}
    </Link>
  );

  return (
    <nav aria-label="Portfolio mode" className="portfolio-mode-control">
      <span className="portfolio-mode-label" aria-hidden="true">View portfolio as</span>
      <div className="portfolio-mode-track" data-active={insurance ? "insurance" : "trading"}>
        <span className="portfolio-mode-thumb" aria-hidden="true" />
        {option("trading", "/", "Trading", !insurance)}
        {option("insurance", "/insurance", "Insurance", insurance)}
      </div>
    </nav>
  );
}
