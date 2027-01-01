"use client";

import { clock, HStack, PlayButton, Text, VStack, Waveform } from "@ws/ui";
import type { ReactNode } from "react";
import { useRecording } from "../../_frame/flow";

/** A recording drawn as it sounds, heard from any place in it, with what can be done to it beneath. */
export function RecordingWave({
  src,
  seconds,
  peaks,
  title,
  children,
}: {
  src: string;
  seconds: number;
  peaks: number[];
  title: string;
  children?: ReactNode;
}) {
  // The address changes with the file, so a new recording is not played from the old.
  const { on, at, toggle, seek } = useRecording({ id: src, src });
  return (
    <VStack spacing="xs">
      <div className="flex min-w-0 items-start gap-md">
        <PlayButton
          playing={on}
          onClick={toggle}
          label={title}
          size="large"
          variant="ink"
          className="mt-md"
        />
        <Waveform
          peaks={peaks}
          duration={seconds}
          at={at}
          onSeek={seek}
          label={`Position in ${title}`}
          size="large"
          className="flex-1"
        />
        <Text as="span" font="subhead" color="tertiary" className="mt-lg shrink-0 tabular-nums">
          {clock(at || seconds)}
        </Text>
      </div>
      <HStack spacing="sm" wrap className="min-h-hit-sm">
        {/* On a phone the acts go beneath the words together, never one by one. */}
        <HStack spacing="sm" wrap className="ms-auto">
          {children}
        </HStack>
      </HStack>
    </VStack>
  );
}
