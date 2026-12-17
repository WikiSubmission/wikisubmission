import { Card, Disclosure, HStack, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { When } from "../../_frame/local-time";
import { OverviewFigure } from "../../_frame/overview-figure";

export function MemberInsight({
  title,
  icon,
  value,
  note,
  preview,
  details,
  children,
}: {
  title: string;
  icon: ReactNode;
  value: string;
  note: string;
  preview: ReactNode;
  details: string;
  children: ReactNode;
}) {
  return (
    <Card className="flex min-w-0 flex-col gap-md w-full">
      <OverviewFigure title={title} icon={icon} value={value} note={note} />
      {preview ? <div className="min-w-0 mt-auto">{preview}</div> : null}
      {children ? (
        <Disclosure
          className="border-t border-hairline-1 -mb-sm"
          summary={
            <Text as="span" font="label-sm">
              {details}
            </Text>
          }
        >
          <VStack spacing="md" className="pb-sm">
            {children}
          </VStack>
        </Disclosure>
      ) : null}
    </Card>
  );
}

export function MemberSection({
  title,
  icon,
  note,
  children,
}: {
  title: string;
  icon: ReactNode;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card padding="none" className="min-w-0 has-open:col-span-full">
      <Disclosure
        summaryClassName="p-md rounded-card hover-wash"
        summary={
          <HStack as="span" spacing="sm">
            <span aria-hidden className="shrink-0">
              {icon}
            </span>
            <VStack as="span" spacing="xs" className="min-w-0 break-words">
              <Text as="span" font="label">
                {title}
              </Text>
              {note ? (
                <Text as="span" font="caption" color="secondary">
                  {note}
                </Text>
              ) : null}
            </VStack>
          </HStack>
        }
      >
        <div className="px-md pb-md">{children}</div>
      </Disclosure>
    </Card>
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
