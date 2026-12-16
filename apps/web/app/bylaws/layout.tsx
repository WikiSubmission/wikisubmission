import type { ReactNode } from "react";
import { NonprofitBar } from "../../components/nonprofit-bar";

export default function BylawsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <NonprofitBar />
      {children}
    </>
  );
}
