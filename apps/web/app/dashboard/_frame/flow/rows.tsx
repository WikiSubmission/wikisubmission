"use client";

import {
  clock,
  cn,
  focusRing,
  LinkElement,
  List,
  Meter,
  PauseGlyph,
  PlayGlyph,
  Text,
} from "@ws/ui";
import type { ComponentProps, ReactNode } from "react";
import { type Recording, useRecording } from "../../../../components/recording";

export type FlowRowProps = (
  | {
      href: string;
      /** What it leads to is a file: `open` in a tab of its own, or `save` to the person's downloads. */
      file?: "open" | "save" | undefined;
      onOpen?: never;
    }
  | { onOpen: () => void; href?: never; file?: never }
  /** It leads nowhere: what is said of it is all there is. */
  | { onOpen?: never; href?: never; file?: never }
) & {
  /** Its picture, which plays it where it has a recording. */
  picture: ReactNode;
  title: string;
  /** Who it is by and what it is filed under. */
  note?: string | undefined;
  /** The language its note is in, where that is not the page's: a verse's words. */
  noteLang?: string | undefined;
  /** How far along it is, as a bar before its note. */
  progress?: { value: number; max: number } | undefined;
  /** Where it stands, as pills at its trailing end, or under its words on a phone. */
  marks?: ReactNode;
  recording?: Recording | null | undefined;
  /** Its length in seconds. */
  duration?: number | null | undefined;
  /** Its menu, after its length. */
  actions?: ReactNode;
  /** Where the list is put in order by hand (`useDragOrder`): its grip, before its picture. */
  grip?: ReactNode;
  /** What makes it a place a dragged row can land. */
  place?: ComponentProps<"li">;
  /** The row in hand fades, and the one it is over takes the fill. */
  drag?: "held" | "landing" | undefined;
};

/** A row's picture, which plays its recording where it has one. */
export function FlowPlay({
  title,
  recording,
  large = false,
  children,
}: {
  title: string;
  recording: Recording | null;
  /** A picture on its own, outside a row's wash: it keeps the page's edge and a card's corners. */
  large?: boolean;
  children: ReactNode;
}) {
  const { on, toggle } = useRecording(recording);
  const room = large ? "" : "m-xs";
  const corner = large ? "rounded-card" : "rounded-control";
  if (!recording) return <span className={cn("shrink-0", room)}>{children}</span>;
  return (
    <button
      type="button"
      aria-label={on ? `Pause ${title}` : `Play ${title}`}
      onClick={toggle}
      data-on={on || undefined}
      className={cn("flow-play relative shrink-0", room, corner, focusRing)}
    >
      {children}
      <span aria-hidden className={cn("flow-play-glyph", corner)}>
        {on ? <PauseGlyph /> : <PlayGlyph />}
      </span>
    </button>
  );
}

/**
 * A thing of the section in a list: press its picture to hear it and the rest of the row to open
 * it, so a list is listened through without leaving it.
 */
export function FlowRow({
  picture,
  title,
  note,
  noteLang,
  progress,
  marks,
  href,
  file,
  onOpen,
  recording,
  duration,
  actions,
  grip,
  place,
  drag,
}: FlowRowProps) {
  const { on, at } = useRecording(recording ?? null);
  const leads = !!(href || onOpen);
  // Its press reaches over the whole row, its picture and its edge included; what else is pressed
  // on the row (play, the grip, the actions) stands above it.
  const target = cn(
    "flex min-h-hit min-w-0 flex-1 items-center gap-sm rounded-control text-start",
    leads && "after:absolute after:inset-0",
    focusRing,
  );
  const art = recording ? null : <span className="m-xs shrink-0">{picture}</span>;
  const label = (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <Text as="span" font="label" color="primary" className="truncate">
          {title}
        </Text>
        {note ? (
          <span className="flex min-w-0 items-center gap-sm">
            {progress ? (
              <span className="min-w-0 flex-1">
                <Meter label={title} surface="page" spoken={note} {...progress} />
              </span>
            ) : null}
            <Text
              as="span"
              font="caption"
              className={cn("truncate", progress && "shrink-0 tabular-nums")}
              {...(noteLang ? { lang: noteLang, dir: "auto" } : {})}
            >
              {note}
            </Text>
          </span>
        ) : null}
        {marks ? (
          <span className="flex flex-wrap gap-xs pt-xs empty:hidden sm:hidden">{marks}</span>
        ) : null}
      </span>
      {marks ? <span className="hidden shrink-0 gap-xs sm:flex">{marks}</span> : null}
      {duration ? (
        <Text as="span" font="subhead" color="tertiary" className="shrink-0 tabular-nums">
          {on || at > 0 ? clock(at) : clock(duration)}
        </Text>
      ) : null}
    </>
  );
  return (
    <li
      {...place}
      className={cn(
        "flex min-w-0 items-center gap-sm rounded-control pe-sm",
        leads && "relative",
        (href || onOpen || recording) && "hover-wash",
        marks && "max-sm:py-xs",
        drag === "held" && "opacity-disabled",
        drag === "landing" && "bg-fill",
      )}
    >
      {grip ? <span className="relative z-raised flex shrink-0 items-center">{grip}</span> : null}
      {recording ? (
        <span className="relative z-raised flex shrink-0">
          <FlowPlay title={title} recording={recording}>
            {picture}
          </FlowPlay>
        </span>
      ) : null}
      {onOpen ? (
        <button type="button" className={target} onClick={onOpen}>
          {art}
          {label}
        </button>
      ) : href ? (
        <LinkElement
          href={href}
          className={target}
          {...(file === "open" ? { as: "a", target: "_blank", rel: "noreferrer" } : {})}
          {...(file === "save" ? { as: "a", download: true } : {})}
        >
          {art}
          {label}
        </LinkElement>
      ) : (
        <span className={target}>
          {art}
          {label}
        </span>
      )}
      {actions ? (
        <span className="relative z-raised flex shrink-0 items-center gap-sm">{actions}</span>
      ) : null}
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
