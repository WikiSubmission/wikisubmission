import { cn, HStack, Text, VStack } from "@ws/ui";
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

/**
 * A titled part of a page: the heading with a mark right after it where one says something of the
 * whole group, what it holds, and beneath that the group's own action (its Add), on a line of its
 * own. Nothing stands at the heading's far edge, where a control reads as a property of the
 * heading, and no sentence stands under it: what the group is shows in what it holds.
 */
export function Group({
  id,
  title,
  mark,
  action,
  children,
}: {
  id: string;
  title: string;
  /** Right after the title: a seal or a badge that holds for the whole group. */
  mark?: ReactNode;
  /** Beneath what the group holds: its Add, a small button with the plus leading its label. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <VStack as="section" aria-labelledby={id} spacing="md" className="min-w-0">
      <HStack spacing="xs" className="min-w-0">
        <Text as="h2" id={id} font="heading">
          {title}
        </Text>
        {mark}
      </HStack>
      {children}
      {action ? <HStack spacing="sm">{action}</HStack> : null}
    </VStack>
  );
}
