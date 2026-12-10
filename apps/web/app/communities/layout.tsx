import type { ReactNode } from "react";
import { communityTrails } from "../../lib/communities/trail";
import { CommunitiesBar } from "./views";

/**
 * Every Communities page under one bar: the places and the groups online as a choice, or, beneath
 * them, the way down to the page shown (`communityTrails`).
 */
export default async function CommunitiesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <CommunitiesBar trails={await communityTrails()} />
      {children}
    </>
  );
}
