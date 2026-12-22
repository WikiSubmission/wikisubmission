import { cn, Disclosure, HStack, VStack } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * A section's main, the panel beside the sidebar: the layout's column already gives it the page
 * margins and the air beneath the bar, so it draws none of its own. It is `content`, where the
 * layout's skip link lands.
 */
export function TabMain({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <main id="content" className={cn("contents", className)}>
      {children}
    </main>
  );
}

/**
 * Keep each section open until the reader folds it. Its action stands between the title and what
 * the section holds, so a list that grows never pushes it down, and folds away with them.
 */
export function Group({
  id,
  title,
  defaultOpen = true,
  subtitle,
  action,
  children,
}: {
  id: string;
  title: string;
  defaultOpen?: boolean;
  subtitle?: ReactNode;
  /** Over what the group holds: its Add, a small button with the plus leading its label. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="dashboard-section min-w-0">
      <Disclosure
        defaultOpen={defaultOpen}
        heading="h2"
        headingFont="heading"
        summary={<span id={id}>{title}</span>}
        subtitle={subtitle}
      >
        <VStack spacing="md" className="min-w-0 pt-md">
          {action ? <HStack spacing="sm">{action}</HStack> : null}
          {children}
        </VStack>
      </Disclosure>
    </section>
  );
}
