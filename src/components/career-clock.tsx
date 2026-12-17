"use client";

import { createContext, useContext, type ReactNode } from "react";

const CareerClock = createContext<string | null>(null);

export function CareerClockProvider({ asOf, children }: { asOf: string; children: ReactNode }) {
  return <CareerClock.Provider value={asOf}>{children}</CareerClock.Provider>;
}

export function useCareerDate(): Date | null {
  const asOf = useContext(CareerClock);
  return asOf ? new Date(asOf) : null;
}
