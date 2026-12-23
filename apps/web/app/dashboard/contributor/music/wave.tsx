"use client";

import { clock, cn, HStack, PlayButton, Text, VStack, Waveform } from "@ws/ui";
import { Children, type ReactNode } from "react";
import { useRecording } from "../../_frame/flow";
import type { Take } from "./reads";

/** A recording drawn as it sounds, heard from any place in it, with what was asked for in it. */
export function TakeWave({
  take,
  title,
  large = false,
  part = null,
  onPart,
  standing,
  mark,
  children,
}: {
  take: Pick<Take, "id" | "src" | "seconds" | "peaks" | "parts"> & { note?: string };
  title: string;
  large?: boolean;
  part?: number | null;
  onPart?: ((part: number | null) => void) | undefined;
  /** What it is among the others, where no note of its own says how it came to be. */
  standing?: string | undefined;
  /** At the leading end of its acts: that it is the one selected. */
  mark?: ReactNode;
  children?: ReactNode;
}) {
  const { on, at, toggle, seek } = useRecording(take.src ? { id: take.id, src: take.src } : null);
  // The parts are asked for in seconds and recorded near them, so a part's place is its share.
  const sum = (parts: Take["parts"]) => parts.reduce((all, p) => all + p.seconds, 0);
  const starts = (index: number) =>
    (sum(take.parts.slice(0, index)) / (sum(take.parts) || 1)) * take.seconds;
  return (
    <VStack spacing="xs" className={cn(!large && "px-md")}>
      <div className="flex min-w-0 items-start gap-md">
        <PlayButton
          playing={on}
          onClick={toggle}
          label={title}
          size={large ? "large" : "regular"}
          variant={large ? "ink" : "quiet"}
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
                  // Hearing it from there says which part the name is.
                  if (i !== part) seek(starts(i));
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
        {large ? null : <div className="self-center">{children}</div>}
      </div>
      {large && (take.note || standing || mark || Children.toArray(children).length) ? (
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
