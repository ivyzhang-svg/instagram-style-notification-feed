"use client";

// State the demo shares between the app inside the phone and the panels
// beside it (on wide screens): which tab is open, and the Behind the scenes
// settings, so the right-hand panel and the Activity tab stay in step.
import { createContext, useContext, useEffect, useState } from "react";
import type { GroupingMode } from "./BehindTheScenes";
import type { View } from "./TabBar";

/** Wide enough for a panel on each side of the phone. */
export const WIDE_QUERY = "(min-width: 1180px) and (min-height: 640px)";
/** Any screen that shows the phone frame: the Demo controls sit outside it. */
export const FRAMED_QUERY = "(min-width: 768px) and (min-height: 640px)";

type DemoState = {
  /** Both panels beside the phone (Demo controls and Behind the scenes). */
  wide: boolean;
  /** The phone frame shows, with the Demo controls beside it. */
  framed: boolean;
  view: View;
  setView: (v: View) => void;
  /** Phones: the Behind the scenes pill is on. Wide screens: the panel is always there. */
  inspect: boolean;
  setInspect: (v: boolean | ((v: boolean) => boolean)) => void;
  /** Show each notification's raw group data under it (wide screens' switch). */
  rowData: boolean;
  setRowData: (v: boolean) => void;
  mode: GroupingMode;
  setMode: (m: GroupingMode) => void;
  lastCall: string | null;
  setLastCall: (c: string | null) => void;
};

const Ctx = createContext<DemoState | null>(null);

export function DemoProvider({ view, setView, children }: { view: View; setView: (v: View) => void; children: React.ReactNode }) {
  const wide = useMediaQuery(WIDE_QUERY);
  const framed = useMediaQuery(FRAMED_QUERY);
  const [inspect, setInspect] = useState(false);
  const [rowData, setRowData] = useState(false);
  const [mode, setMode] = useState<GroupingMode>("post");
  const [lastCall, setLastCall] = useState<string | null>(null);
  return (
    <Ctx.Provider value={{ wide, framed, view, setView, inspect, setInspect, rowData, setRowData, mode, setMode, lastCall, setLastCall }}>
      {children}
    </Ctx.Provider>
  );
}

export function useDemo() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useDemo needs <DemoProvider>");
  return ctx;
}

function useMediaQuery(query: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatch(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return match;
}
