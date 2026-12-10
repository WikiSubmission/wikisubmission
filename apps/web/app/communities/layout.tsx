import type { ReactNode } from "react";
import { CommunitiesBar } from "./views";

/** Every Communities page under one bar: the places and the groups online as a choice. */
export default function CommunitiesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <CommunitiesBar />
      {children}
    </>
  );
}
