import type { ReactNode } from "react";
import { NonprofitBar } from "../../components/nonprofit-bar";

export default function BrandLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <NonprofitBar />
      {children}
    </>
  );
}
