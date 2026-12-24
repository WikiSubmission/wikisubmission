import type { ReactNode } from "react";
import { studioEntries } from "../../lib/studio/catalog";
import { BarSlotProvider } from "./bar-slot";
import { CardsPast } from "./cards-past";
import { StudioBar, type StudioEntry } from "./studio-bar";

/** What the bar finds. A read that fails leaves it with nothing to find, not the page. */
async function entries(): Promise<StudioEntry[]> {
  try {
    return await studioEntries();
  } catch (error) {
    console.warn(`studio search unavailable: ${String(error)}`);
    return [];
  }
}

/** Every Studio page under one bar. */
export default async function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <CardsPast>
      <BarSlotProvider>
        <StudioBar entries={await entries()} />
        {children}
      </BarSlotProvider>
    </CardsPast>
  );
}
