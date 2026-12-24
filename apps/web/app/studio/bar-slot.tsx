"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import { createPortal } from "react-dom";

const SlotContext = createContext<{
  slot: HTMLElement | null;
  set: (el: HTMLElement | null) => void;
}>({ slot: null, set: () => {} });

/** Lets a Studio page put its own acts in the bar above it. */
export function BarSlotProvider({ children }: { children: ReactNode }) {
  const [slot, set] = useState<HTMLElement | null>(null);
  return <SlotContext value={{ slot, set }}>{children}</SlotContext>;
}

/** Where they stand in the bar. It takes no room while a page has none. */
export function BarSlot() {
  return <div ref={useContext(SlotContext).set} className="contents" />;
}

/** A page's acts, drawn in the bar for as long as the page is shown. */
export function InBar({ children }: { children: ReactNode }) {
  const { slot } = useContext(SlotContext);
  return slot ? createPortal(children, slot) : null;
}
