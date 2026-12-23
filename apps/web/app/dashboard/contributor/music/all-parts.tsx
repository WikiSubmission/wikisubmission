"use client";

import {
  Button,
  CheckGlyph,
  CopyGlyph,
  clock,
  HStack,
  ListGlyph,
  Sheet,
  Text,
  useToast,
  VStack,
} from "@ws/ui";
import { useState } from "react";
import { directionOf, type Score, scoreFacts, scoreText, stretchOf } from "./music";
import type { Piece, Take } from "./reads";

/**
 * A take read whole, every part's lyrics and music in order, and copied as one text, to be worked on
 * elsewhere. A draft of the take is what is read, as it is where a part is pointed at.
 */
export function AllParts({ title, piece, take }: { title: string; piece: Piece; take: Take }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { toast, show } = useToast({ inline: true });
  const drafted = piece.draft && take.changes ? piece.draft : null;
  const score: Score = drafted ?? take.score;
  const copy = () =>
    void navigator.clipboard.writeText(scoreText(title, score, take.seconds)).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => show("Not copied. Select the text instead.", "danger"),
    );
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <ListGlyph aria-hidden />
        All parts
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="All parts"
        note={`${scoreFacts(score, take.seconds).join(", ")}${drafted ? ". With the draft\u2019s changes." : ""}`}
        footer={
          <Button variant="primary" onClick={copy}>
            {copied ? <CheckGlyph aria-hidden /> : <CopyGlyph aria-hidden />}
            {copied ? "Copied" : "Copy all"}
          </Button>
        }
      >
        <VStack spacing="lg">
          {score.sections.map((part, i) => {
            const { from, to } = stretchOf(score.sections, i, take.seconds);
            return (
              <VStack key={from} as="section" aria-label={part.name} spacing="xs">
                <HStack spacing="sm">
                  <Text as="h3" font="label-sm" className="min-w-0 flex-1">
                    {part.name}
                  </Text>
                  <Text as="span" font="subhead" color="tertiary" className="tabular-nums">
                    {clock(from)} to {clock(to)}
                  </Text>
                </HStack>
                {part.words.length ? (
                  <Text className="whitespace-pre-wrap">{part.words.join("\n")}</Text>
                ) : null}
                <Text font="subhead" color="secondary">
                  {directionOf(part.sound)}
                </Text>
              </VStack>
            );
          })}
        </VStack>
        {toast}
      </Sheet>
    </>
  );
}
