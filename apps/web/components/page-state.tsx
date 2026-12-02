import { BACKDROP_HOST, Backdrop, cn, HStack, Shell, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * A whole page that has nothing to show: one that is not here, or one that failed. It stands on
 * the site's own ground, the meridians the front page opens on, rather than a figure: the status
 * small above (`code`, such as 404), the title at the hero's size, one line, then the ways on.
 * The navbar above keeps its own links, so leaving is always one press away.
 */
export function PageState({
  code,
  title,
  line,
  actions,
  note,
}: {
  /** The status, small above the title, where it says something a reader can quote. */
  code?: string;
  title: string;
  line: string;
  actions: ReactNode;
  /** A caption beneath, such as a reference to quote when reporting a failure. */
  note?: ReactNode;
}) {
  return (
    <main id="content" className={cn(BACKDROP_HOST, "flex flex-1 items-center py-section-lg")}>
      <Backdrop kind="meridians" />
      <Shell width="narrow">
        <VStack alignment="center" spacing="lg" className="text-center">
          <VStack alignment="center" spacing="sm">
            {code ? (
              <Text font="caption" color="tertiary" className="font-semibold tabular-nums">
                {code}
              </Text>
            ) : null}
            <Text as="h1" font="hero" className="text-balance">
              {title}
            </Text>
            <Text font="lead" className="text-balance">
              {line}
            </Text>
          </VStack>
          <HStack wrap className="justify-center">
            {actions}
          </HStack>
          {note ? <Text font="caption">{note}</Text> : null}
        </VStack>
      </Shell>
    </main>
  );
}
