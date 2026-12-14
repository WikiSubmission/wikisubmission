"use client";

import { site } from "@ws/site";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The site's footer on every page but the dashboard's and the chat's. A dashboard page is a tool:
 * its sidebar keeps its place beneath the bars for the whole of the page, which a footer beneath
 * the desk would pull it up past, and its links are in the navbar's menu. The chat fills the
 * window down to its composer, the dock: a footer under the conversation rose into view beneath
 * the composer as the keyboard came up on a phone. The footer itself stays a server component;
 * this only decides whether it is shown.
 */
export function SiteFooter({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (path === site.dashboard || path.startsWith(`${site.dashboard}/`)) return null;
  if (path === site.chat) return null;
  return children;
}

/** Home and Apps already offer both platforms just above the footer. */
export function FooterDownloads({ children }: { children: ReactNode }) {
  const path = usePathname();
  return path === "/" || path === site.apps ? null : children;
}
