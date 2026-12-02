/*
 * Type-only: `pnpm --filter @ws/ui typecheck` compiles this and nothing runs it. ButtonLink takes
 * the app's router link through `as` and its props with it, so an address inside the site is a
 * client navigation rather than a full page load.
 */
import type { ReactNode } from "react";
import { ButtonLink } from "./button.tsx";

/** Stands in for the app's router link: an address it requires and a prop of its own. */
function RouterLink(props: {
  href: string;
  prefetch?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return <a {...props} />;
}

export const routed = (
  <ButtonLink as={RouterLink} href="/quran" prefetch={false} variant="glass">
    Read
  </ButtonLink>
);

export const anchor = (
  <ButtonLink href="https://example.org" target="_blank" rel="noreferrer">
    Leave
  </ButtonLink>
);

// @ts-expect-error The router link requires its address.
export const missing = <ButtonLink as={RouterLink}>Read</ButtonLink>;
