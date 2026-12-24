import { HStack, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { ShelfName } from "../../components/shelf-name";

/** A section of a Studio page. One that shows only its first names the way to all of it. */
export function StudioSection({
  id,
  title,
  href,
  action,
  children,
}: {
  id: string;
  title: string;
  href?: string;
  /** What is done with all of it, at the trailing end of its name. */
  action?: ReactNode;
  children: ReactNode;
}) {
  const name = href ? (
    <ShelfName id={id} href={href} title={title} font="title" level="h2" />
  ) : (
    <Text as="h2" font="title" id={id}>
      {title}
    </Text>
  );
  return (
    <VStack as="section" spacing="md" aria-labelledby={id}>
      {action ? (
        <HStack spacing="sm" alignment="center" className="justify-between" wrap>
          {name}
          {action}
        </HStack>
      ) : (
        name
      )}
      {children}
    </VStack>
  );
}
