import { cn, Disclosure, HStack, VStack } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * A section's main, the panel beside the sidebar: the layout's column already gives it the page
 * margins and the air beneath the bar, so it draws none of its own. It is `content`, where the
 * layout's skip link lands.
 */
export function TabMain({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <main id="content" className={cn("flex min-w-0 flex-1 flex-col", className)}>
      {children}
    </main>
  );
}

/** Keep each section open until the reader folds it. Its actions stay with its contents. */
export function Group({
  id,
  title,
  defaultOpen = true,
  mark,
  action,
  children,
}: {
  id: string;
  title: string;
  defaultOpen?: boolean;
  /** Right after the title: a seal or a badge that holds for the whole group. */
  mark?: ReactNode;
  /** Beneath what the group holds: its Add, a small button with the plus leading its label. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <Disclosure
        defaultOpen={defaultOpen}
        heading="h2"
        headingFont="heading"
        summary={
          <>
            <span id={id}>{title}</span>
            {mark}
          </>
        }
      >
        <VStack spacing="md" className="min-w-0 pt-md">
          {children}
          {action ? <HStack spacing="sm">{action}</HStack> : null}
        </VStack>
      </Disclosure>
    </section>
  );
}
