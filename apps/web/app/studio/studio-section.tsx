import { Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { ShelfName } from "../../components/shelf-name";

/** A section of a Studio page. One that shows only its first names the way to all of it. */
export function StudioSection({
  id,
  title,
  href,
  children,
}: {
  id: string;
  title: string;
  href?: string;
  children: ReactNode;
}) {
  return (
    <VStack as="section" spacing="md" aria-labelledby={id}>
      {href ? (
        <ShelfName id={id} href={href} title={title} font="title" level="h2" />
      ) : (
        <Text as="h2" font="title" id={id}>
          {title}
        </Text>
      )}
      {children}
    </VStack>
  );
}
