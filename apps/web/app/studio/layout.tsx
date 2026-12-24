import type { ReactNode } from "react";
import { shelfOrder, studioEntries } from "../../lib/studio/catalog";
import { BarSlotProvider } from "./bar-slot";
import { CardsPast } from "./cards-past";
import type { StudioEntry } from "./match";
import { StudioBar } from "./studio-bar";
import { StudioSearchProvider } from "./studio-search";

/** What its search finds. A read that fails leaves it with nothing to find, not the page. */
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
  const [search, order] = await Promise.all([entries(), shelfOrder()]);
  return (
    <CardsPast>
      <BarSlotProvider>
        <StudioSearchProvider entries={search}>
          <StudioBar entries={search} order={order} />
          {children}
        </StudioSearchProvider>
      </BarSlotProvider>
    </CardsPast>
  );
}
