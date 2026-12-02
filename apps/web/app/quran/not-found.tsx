import { ButtonLink } from "@ws/ui";
import { NOT_FOUND } from "../../content/meta";
import { pageMeta } from "../../lib/meta/page-meta";
import { chaptersHref, plainState } from "../../lib/reader/href";
import { QuranFrame } from "./_shell/frame";
import { SheetState } from "./_shell/sheet-state";

export const metadata = pageMeta({ kind: "page", ...NOT_FOUND, path: "/404", index: false });

/**
 * A reader address that names nothing: a sura past 114, an appendix that does not exist. It
 * registers a place as any page does, so the frame stops waiting for one: the bar takes its name
 * and the dock stands beneath, with search and the tabs a way on.
 */
export default function ReaderNotFound() {
  return (
    <QuranFrame state={plainState} place={{ kind: "document", title: NOT_FOUND.title }}>
      <SheetState
        title={NOT_FOUND.title}
        line="There is no sura, verse or appendix at this address."
        actions={<ButtonLink href={chaptersHref(plainState)}>All suras</ButtonLink>}
      />
    </QuranFrame>
  );
}
