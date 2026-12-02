import { ButtonLink } from "@ws/ui";
import { NOT_FOUND } from "../../../../content/meta";
import { pageMeta } from "../../../../lib/meta/page-meta";
import { plainState, topicsHref } from "../../../../lib/reader/href";
import { QuranFrame } from "../../_shell/frame";
import { SheetState } from "../../_shell/sheet-state";

export const metadata = pageMeta({ kind: "page", ...NOT_FOUND, path: "/404", index: false });

/**
 * A topic's address that names none: the reader's not found, said of a topic rather than of a
 * sura or an appendix, with the way to every topic.
 */
export default function TopicNotFound() {
  return (
    <QuranFrame state={plainState} place={{ kind: "document", title: NOT_FOUND.title }}>
      <SheetState
        title={NOT_FOUND.title}
        line="There is no topic at this address."
        actions={<ButtonLink href={topicsHref(plainState)}>All topics</ButtonLink>}
      />
    </QuranFrame>
  );
}
