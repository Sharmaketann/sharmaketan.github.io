import { PORTFOLIO_CONFIG } from "@/data/portfolio.config";
import { Arcade } from "./arcade";
import { VisitCounter } from "./visit-counter";
import Link from "next/link";
import { PortfolioModeSwitch } from "./portfolio-mode-switch";

export function Footer() {
  return (
    <footer>
      <div data-trading-chrome><Arcade /></div>
      <div className="portfolio-footer-row">
      <div className="portfolio-footer-meta">
        <div data-trading-chrome><VisitCounter /></div>
        <p className="text-gray-500 dark:text-gray-400 text-sm">
          © {new Date().getFullYear()}&nbsp;
          <a
            href={PORTFOLIO_CONFIG.socials.x}
            target="_blank"
            rel="noopener noreferrer"
          >
            {PORTFOLIO_CONFIG.name}.
          </a>
          &nbsp; All rights reserved.
        </p>
        <div className="flex items-center gap-3">
          <Link
            href="/contact"
            className="text-xs text-gray-600 dark:text-gray-300 hover:text-[#c08a3e] dark:hover:text-[#c08a3e] transition-colors"
          >
            Contact
          </Link>
          <span className="h-2.5 w-px bg-gray-200 dark:bg-zinc-800" />
          <Link
            href="/colophon"
            className="text-xs text-gray-600 dark:text-gray-300 hover:text-[#c08a3e] dark:hover:text-[#c08a3e] transition-colors"
          >
            Colophon
          </Link>
        </div>
      </div>
      <PortfolioModeSwitch />
      </div>
    </footer>
  );
}
