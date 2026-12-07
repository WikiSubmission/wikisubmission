import { Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * A field's name above it, and the field: the label for `htmlFor` where the field is one control,
 * the name alone where it is a set (a segmented choice, a suggesting field with its role).
 */
export function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <VStack spacing="xs">
      {htmlFor ? (
        <Text as="label" htmlFor={htmlFor} font="label">
          {label}
        </Text>
      ) : (
        <Text font="label">{label}</Text>
      )}
      {children}
    </VStack>
  );
}
