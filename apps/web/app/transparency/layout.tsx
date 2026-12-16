import type { ReactNode } from "react";
import { NonprofitBar } from "../../components/nonprofit-bar";

export default function TransparencyLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <NonprofitBar />
      {children}
    </>
  );
}
