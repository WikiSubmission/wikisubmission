import { Disclosure, HStack, Text } from "@ws/ui";
import type { ReactNode } from "react";

export function MemberSection({
  title,
  note,
  danger,
  children,
}: {
  title: string;
  note?: ReactNode;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <Disclosure
      summary={
        <HStack as="span" wrap spacing="xs" className="justify-between">
          <Text as="span" font="label">
            {title}
          </Text>
          {note ? (
            <Text
              as="span"
              font="subhead"
              color={danger ? "danger" : "secondary"}
              className="min-w-0 break-words"
            >
              {note}
            </Text>
          ) : null}
        </HStack>
      }
    >
      {children}
    </Disclosure>
  );
}
