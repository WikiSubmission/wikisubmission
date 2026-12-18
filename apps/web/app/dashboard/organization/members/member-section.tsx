import { Card, Disclosure, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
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
          className="border-t border-hairline-1"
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
