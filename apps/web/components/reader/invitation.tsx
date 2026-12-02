import { HStack, Text, VStack } from "@ws/ui";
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
  children,
}: {
  glyph: ReactNode;
  title: string;
  /** The chips: examples to search or to ask. */
  tries: ReactNode;
  children?: ReactNode;
}) {
  return (
    <VStack spacing="md" className="pt-section-sm">
      <VStack alignment="center" className="text-center">
        <Text as="span" font="title" color="tertiary" aria-hidden className="flex">
          {glyph}
        </Text>
        <Text font="hero">{title}</Text>
      </VStack>
      <HStack spacing="xs" wrap className="justify-center">
        {tries}
      </HStack>
      {children}
    </VStack>
  );
}
