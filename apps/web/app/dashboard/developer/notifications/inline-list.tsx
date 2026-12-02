"use client";

import { TextButton } from "@ws/ui";
import { Fragment, type ReactNode, useState } from "react";
import { count } from "../../../../lib/format";

/** How many of a list are named before the rest is counted, so a large send stays one line. */
const NAMED = 12;

/**
 * Items inline, comma separated: the first NAMED of them, then how many more as a press that
 * names the rest in place.
 */
export function Inline({ items }: { items: Array<{ key: string; node: ReactNode }> }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, NAMED);
  const more = items.length - shown.length;
  return (
    <>
      {shown.map((item, i) => (
        <Fragment key={item.key}>
          {i ? ", " : null}
          {item.node}
        </Fragment>
      ))}
      {more ? (
        <>
          {", "}
          <TextButton font="subhead" onClick={() => setAll(true)}>
            {`and ${count(more)} more`}
          </TextButton>
        </>
      ) : null}
    </>
  );
}
