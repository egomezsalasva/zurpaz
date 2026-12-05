"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from "react";
import type { Credits } from "@/lib/credits/credit-fields";

const CreditsContext = createContext<{
  credits: Credits;
  setCredits: (credits: Credits) => void;
} | null>(null);

export function CreditsProvider({
  initial,
  children,
}: {
  initial: Credits;
  children: ReactNode;
}) {
  const [credits, setCreditsState] = useState(initial);
  const setCredits = useCallback((next: Credits) => {
    setCreditsState(next);
  }, []);

  return (
    <CreditsContext.Provider value={{ credits, setCredits }}>
      {children}
    </CreditsContext.Provider>
  );
}

export function useCredits() {
  const value = useContext(CreditsContext);
  if (!value) {
    throw new Error("useCredits must be used within CreditsProvider.");
  }
  return value;
}
