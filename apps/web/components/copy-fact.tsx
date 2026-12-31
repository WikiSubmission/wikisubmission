import { Fact, Rail, TextLink } from "@ws/ui";
import type { ReactNode } from "react";
import { CopyText } from "./copy-text";

/** A fact's own act, at the trailing edge of its row, so one stands under another. */
export const AtEnd = ({ children }: { children: ReactNode }) => (
  <span className="ms-auto shrink-0 ps-sm">{children}</span>
);

/**
 * A fact to take elsewhere, an ID, an address or a hash, with its copy button at the row's end.
 * The value keeps to one line: it scrolls sideways, fading where more lies past. An address is
 * shown without its scheme, which the copy keeps; with `href` it opens in a new tab.
 */
export function CopyFact({
  name,
  value,
  label,
  href,
}: {
  name: string;
  value: string;
  /** What the button does, for whoever hears it: "Copy the ID". */
  label: string;
  href?: string;
}) {
  const shown = value.replace(/^https?:\/\//, "");
  return (
    <Fact
      name={name}
      scrolls
      accessory={
        <AtEnd>
          <CopyText text={value} label={label} />
        </AtEnd>
      }
    >
      <Rail className="flex-1">
        <span className="shrink-0 whitespace-nowrap">
          {href ? (
            <TextLink href={href} target="_blank">
              {shown}
            </TextLink>
          ) : (
            shown
          )}
        </span>
      </Rail>
    </Fact>
  );
}
