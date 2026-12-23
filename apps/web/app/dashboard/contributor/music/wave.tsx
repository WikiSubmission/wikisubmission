"use client";

import { clock, cn, HStack, PlayButton, Text, VStack, Waveform } from "@ws/ui";
import { Children, type ReactNode } from "react";
import { useRecording } from "../../_frame/flow";
import { stretchOf } from "./music";
import type { Take } from "./reads";

/** A recording drawn as it sounds, heard from any place in it, with what was asked for in it. */
export function TakeWave({
  take,
  title,
  large = false,
  flush = false,
  part = null,
  onPart,
  standing,
  mark,
  children,
}: {
  take: Pick<Take, "id" | "src" | "seconds" | "peaks"> & {
    note?: string;
    parts: ReadonlyArray<{ name: string; seconds: number }>;
  };
  title: string;
  large?: boolean;
  /** Small, and alone where the room has its own margins: no inset, and no acts after it. */
  flush?: boolean;
  part?: number | null;
  onPart?: ((part: number | null) => void) | undefined;
  /** What it is among the others, where no note of its own says how it came to be. */
  standing?: string | undefined;
  /**
   * At the leading end of its acts: whether it is the one selected. A small one with it has its acts
   * beneath, as a large one does, so neither is squeezed.
   */
  mark?: ReactNode;
  children?: ReactNode;
}) {
  const { on, at, toggle, seek, stretch } = useRecording(
    take.src ? { id: take.id, src: take.src } : null,
  );
  const set = large || !!mark;
  return (
    <VStack spacing="xs" className={cn(!set && !flush && "px-md")}>
      <div className="flex min-w-0 items-start gap-md">
        <PlayButton
          playing={on}
          onClick={toggle}
          label={title}
          size={large ? "large" : "regular"}
          variant={set || flush ? "ink" : "quiet"}
          className={cn(large && "mt-md")}
        />
        <Waveform
          peaks={take.peaks}
          duration={take.seconds}
          at={at}
          onSeek={take.src ? seek : undefined}
          label={`Position in ${title}`}
          size={large ? "large" : "small"}
          parts={large ? take.parts : []}
          part={part}
          onPart={
            onPart
              ? (i) => {
                  onPart(i === part ? null : i);
                  // Hearing it alone says which part the name is.
                  if (i === part) return;
                  const { from, to } = stretchOf(take.parts, i, take.seconds);
                  stretch(from, to);
                }
              : undefined
          }
          className="flex-1"
        />
        <Text
          as="span"
          font="subhead"
          color="tertiary"
          className={cn("shrink-0 tabular-nums", large ? "mt-lg" : "self-center")}
        >
          {clock(at || take.seconds)}
        </Text>
        {set || flush ? null : <div className="self-center">{children}</div>}
      </div>
      {set && (take.note || standing || mark || Children.toArray(children).length) ? (
        <HStack spacing="sm" wrap className="min-h-hit-sm">
          {mark}
          {take.note || standing ? (
            <Text font="subhead" color="tertiary" className="min-w-1/2 flex-1 text-pretty">
              {[take.note, standing].filter(Boolean).join(". ")}
            </Text>
          ) : null}
          {/* On a phone the acts go beneath the words together, never one by one. */}
          <HStack spacing="sm" wrap className="ms-auto">
            {children}
          </HStack>
        </HStack>
      ) : null}
    </VStack>
  );
}
