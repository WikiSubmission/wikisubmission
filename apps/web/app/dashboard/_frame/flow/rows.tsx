"use client";

import { Beat, clock, cn, focusRing, LinkElement, List, PauseGlyph, PlayGlyph, Text } from "@ws/ui";
import type { ReactNode } from "react";
import { type Recording, useRecording } from "./recording";

export interface FlowRowProps {
  /** Its picture, which plays it where it has a recording. */
  picture: ReactNode;
  title: string;
  /** Who it is by and what it is filed under. */
  note?: string | undefined;
  /** Its page. */
  href: string;
  recording?: Recording | null | undefined;
  /** Its length in seconds. */
  duration?: number | null | undefined;
}

/** A row's picture, which plays its recording where it has one. */
export function FlowPlay({
  title,
  recording,
  children,
}: {
  title: string;
  recording: Recording | null;
  children: ReactNode;
}) {
  const { on, toggle } = useRecording(recording);
  if (!recording) return <span className="m-xs shrink-0">{children}</span>;
  return (
    <button
      type="button"
      aria-label={on ? `Pause ${title}` : `Play ${title}`}
      onClick={toggle}
      data-on={on || undefined}
      className={cn("flow-play relative m-xs shrink-0 rounded-control", focusRing)}
    >
      {children}
      <span aria-hidden className="flow-play-glyph rounded-control">
        {on ? <PauseGlyph /> : <PlayGlyph />}
      </span>
    </button>
  );
}

/**
 * A thing of the section in a list: press its picture to hear it and the rest of the row to open
 * it, so a list is listened through without leaving it.
 */
export function FlowRow({ picture, title, note, href, recording, duration }: FlowRowProps) {
  const { on, at } = useRecording(recording ?? null);
  return (
    <li className="hover-wash flex min-w-0 items-center gap-sm rounded-control pe-sm">
      <FlowPlay title={title} recording={recording ?? null}>
        {picture}
      </FlowPlay>
      <LinkElement
        href={href}
        className={cn(
          "flex min-h-hit min-w-0 flex-1 items-center gap-sm rounded-control",
          focusRing,
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <Text as="span" font="label" color="primary" className="truncate">
            {title}
          </Text>
          {note ? (
            <Text as="span" font="caption" className="truncate">
              {note}
            </Text>
          ) : null}
        </span>
        {duration ? (
          <Text as="span" font="subhead" color="tertiary" className="shrink-0 tabular-nums">
            {on || at > 0 ? clock(at) : clock(duration)}
          </Text>
        ) : null}
      </LinkElement>
    </li>
  );
}

/** Things of the section, a row each. */
export function FlowRows({ children }: { children: ReactNode }) {
  return (
    <List as="ul" variant="plain" className="flow-rows">
      {children}
    </List>
  );
}

/** A picture whose thing is being made: the beat over it, in the tile's own ink. */
export function Making({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className="relative block">
      {children}
      {on ? <Beat className="flow-beat" /> : null}
    </span>
  );
}
