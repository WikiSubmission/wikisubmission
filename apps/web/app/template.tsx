import type { ReactNode } from "react";
import { PageTransition } from "../components/page-transition";

/** The route gets its scroll behavior when its segment changes. */
export default function Template({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
