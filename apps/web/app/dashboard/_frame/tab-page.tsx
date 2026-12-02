import { cn, HStack, Spacer, Text, VStack } from "@ws/ui";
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
 * whole group, an aside at its trailing end, and, where the group needs a word of what it is, one
 * line close beneath the heading in the caption.
 */
export function Group({
  id,
  title,
  mark,
  aside,
  note,
  children,
}: {
  id: string;
  title: string;
  /** Right after the title: a seal or a badge that holds for the whole group. */
  mark?: ReactNode;
  /** At the heading's trailing end: the plus that adds to the group, as a store's sections have. */
  aside?: ReactNode;
  /** What the group is, in a line, held close to the heading rather than with the content. */
  note?: ReactNode;
  children: ReactNode;
}) {
  const heading = (
    <HStack>
      <HStack spacing="xs" className="min-w-0">
        <Text as="h2" id={id} font="heading">
          {title}
        </Text>
        {mark}
      </HStack>
      {aside ? (
        <>
          <Spacer />
          {aside}
        </>
      ) : null}
    </HStack>
  );
  return (
    <VStack as="section" aria-labelledby={id} spacing="md" className="min-w-0">
      {note ? (
        <VStack spacing="xs">
          {heading}
          <Text font="caption">{note}</Text>
        </VStack>
      ) : (
        heading
      )}
      {children}
    </VStack>
  );
}
