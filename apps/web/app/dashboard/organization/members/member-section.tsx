import { Disclosure, HStack, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { When } from "../../_frame/local-time";

export function MemberSection({
  title,
  icon,
  note,
  danger,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon: ReactNode;
  note?: ReactNode;
  danger?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <Disclosure
      defaultOpen={defaultOpen}
      summary={
        <HStack as="span" spacing="md" className="py-xs">
          <span aria-hidden className="shrink-0">
            {icon}
          </span>
          <VStack as="span" spacing="xs" className="min-w-0 break-words">
            <Text as="span" font="label">
              {title}
            </Text>
            {note ? (
              <Text as="span" font="caption" color={danger ? "danger" : "secondary"}>
                {note}
              </Text>
            ) : null}
          </VStack>
        </HStack>
      }
    >
      {children}
    </Disclosure>
  );
}

export function MemberEvent({
  title,
  at,
  children,
}: {
  title: string;
  at: string;
  children?: ReactNode;
}) {
  return (
    <li className="relative ms-xs border-s border-hairline-1 ps-md pb-md last:border-transparent last:pb-0">
      <span aria-hidden className="absolute -start-xs top-xs size-sm rounded-pill bg-ink-3" />
      <VStack spacing="xs" className="break-words">
        <Text font="label">{title}</Text>
        {children ? <Text font="subhead">{children}</Text> : null}
        <Text font="caption" color="secondary">
          <When iso={at} />
        </Text>
      </VStack>
    </li>
  );
}
