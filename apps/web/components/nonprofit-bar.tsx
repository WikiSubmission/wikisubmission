"use client";

import { usePathname } from "next/navigation";
import { legalGroup } from "../lib/legal";
import { SectionBar } from "./section-bar";

export function NonprofitBar() {
  return <SectionBar group={legalGroup} selected={usePathname()} />;
}
