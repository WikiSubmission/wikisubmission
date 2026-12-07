import { cn, HStack, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * What an empty search or chat opens with: the section's glyph over one large line, then a few
 * things to try as chips, centered. Anything after the chips (a door to the chat) follows them.
 * The glyph takes the title role's size and the tertiary ink here, so a caller passes it bare
 * with `glyph-text`, which sizes it to the type around it.
 */
export function Invitation({
  glyph,
  title,
  tries,
  anchored = false,
  subject,
  children,
}: {
  glyph: ReactNode;
  title: string;
  /** The chips: examples to search or to ask. */
  tries: ReactNode;
  /**
   * In a page that fills the window above its dock (the chat): the invitation takes the room, its
   * words centered in it and the chips resting at the foot, by the composer.
   */
  anchored?: boolean;
  /** What the chat was begun about, beneath the title: a verse's compact card. */
  subject?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <VStack spacing="md" className={anchored ? "flex-1" : "pt-section-sm"}>
      <VStack alignment="center" className={cn("text-center", anchored && "flex-1 justify-center")}>
        <Text as="span" font="title" color="tertiary" aria-hidden className="flex">
          {glyph}
        </Text>
        <Text font="hero">{title}</Text>
        {subject ? <div className="w-full pt-md text-left">{subject}</div> : null}
      </VStack>
      <HStack spacing="xs" wrap className="justify-center">
        {tries}
      </HStack>
      {children}
    </VStack>
  );
}
