import type { ReactNode } from "react";
import { NonprofitBar } from "../../components/nonprofit-bar";

export default function ContactLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <NonprofitBar />
      {children}
    </>
  );
}
