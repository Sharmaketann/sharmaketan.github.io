"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const CareerClock = createContext<string | null>(null);

export function CareerClockProvider({ asOf, children }: { asOf: string; children: ReactNode }) {
  // Seed from SSR for matching markup, then refresh even on cached pages or a tab left open.
  const [timestamp, setTimestamp] = useState(asOf);

  useEffect(() => {
    function refresh() {
      const now = new Date().toISOString();
      setTimestamp((previous) => previous.slice(0, 7) === now.slice(0, 7) ? previous : now);
    }

    refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return <CareerClock.Provider value={timestamp}>{children}</CareerClock.Provider>;
}

export function useCareerDate(): Date | null {
  const timestamp = useContext(CareerClock);
  return useMemo(() => timestamp ? new Date(timestamp) : null, [timestamp]);
}
