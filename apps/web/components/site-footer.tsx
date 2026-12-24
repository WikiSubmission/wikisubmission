"use client";

import { site } from "@ws/site";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The site's footer on every page but the chat's, the dashboard's included. The chat fills the
 * window down to its composer, the dock: a footer under the conversation rose into view beneath
 * the composer as the keyboard came up on a phone. The footer itself stays a server component;
 * this only decides whether it is shown.
 */
export function SiteFooter({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (path === site.chat) return null;
  return children;
}
