"use client";

import {
  Button,
  Card,
  CheckGlyph,
  CopyGlyph,
  clock,
  cn,
  HStack,
  InPlaceText,
  ListGlyph,
  Sheet,
  Text,
  useToast,
  VStack,
} from "@ws/ui";
import { useRef, useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { useFlow } from "../../_frame/flow";
import { setTakePart } from "./actions";
import { directionOf, type Score, scoreFacts, scoreText, stretchOf } from "./music";
import type { Piece, Take } from "./reads";

/**
 * A take read whole, every part's lyrics and music in order, and copied as one text, to be worked on
 * elsewhere. A draft of the take is what is read, as it is where a part is pointed at. Each is changed
 * where it stands, as many as are wanted, and the draft they make opens once this is closed.
 */
export function AllParts({
  track,
  title,
  piece,
  take,
  changeable,
  open,
  onOpen,
  onRead,
}: {
  track: string;
  title: string;
  piece: Piece;
  take: Take;
  /** Nothing is being made, and any draft is of this take's own parts. */
  changeable: boolean;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** Opens the draft. */
  onRead: () => void;
}) {
  const { say } = useFlow();
  const shown = useRef(open);
  shown.current = open;
  const changed = useRef(false);
  const [busy, setBusy] = useState(false);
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
  const save = (at: number, field: "words" | "sound") =>
    changeable
      ? async (typed: string) => {
          setBusy(true);
          const refused = await tried(setTakePart(track, take.id, at, field, typed));
          setBusy(false);
          // Closed from the field itself, the sheet is gone by the time what was typed is saved.
          if (!shown.current) {
            if (refused) say(refused, "danger");
            else onRead();
          } else if (refused) show(refused, "danger");
          else changed.current = true;
          return refused;
        }
      : undefined;
  const close = () => {
    onOpen(false);
    if (changed.current && drafted) onRead();
    changed.current = false;
  };
  return (
    <>
      <Button onClick={() => onOpen(true)}>
        <ListGlyph aria-hidden />
        All parts
      </Button>
      <Sheet
        open={open}
        onClose={close}
        title="All parts"
        note={`${scoreFacts(score, take.seconds).join(", ")}${drafted ? ". With the draft\u2019s changes." : ""}`}
        footer={
          // Pressed from a field, either would go by the words before it was saved.
          <>
            <Button variant={drafted ? "bordered" : "primary"} disabled={busy} onClick={copy}>
              {copied ? <CheckGlyph aria-hidden /> : <CopyGlyph aria-hidden />}
              {copied ? "Copied" : "Copy all"}
            </Button>
            {drafted ? (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => {
                  changed.current = false;
                  onOpen(false);
                  onRead();
                }}
              >
                Review draft
              </Button>
            ) : null}
          </>
        }
      >
        {/* A card for each, so where one part ends and the next begins is seen before it is read. */}
        <VStack spacing="sm">
          {score.sections.map((part, i) => {
            const sings = part.words.length > 0 || !!take.parts[i]?.words.length;
            const { from, to } = stretchOf(score.sections, i, take.seconds);
            return (
              <Card key={from} role="group" aria-label={part.name}>
                <HStack spacing="sm" className="pb-md">
                  <Text as="h3" font="heading" className="min-w-0 flex-1">
                    {part.name}
                  </Text>
                  <Text as="span" font="subhead" color="tertiary" className="tabular-nums">
                    {clock(from)} to {clock(to)}
                  </Text>
                </HStack>
                {/* Far enough apart that the wash of one never meets the other's. */}
                <VStack spacing="md">
                  {sings ? (
                    <InPlaceText
                      label={`Lyrics of ${part.name}`}
                      font="body"
                      multiline
                      among
                      value={part.words.join("\n")}
                      placeholder="Add lyrics"
                      onSave={save(i, "words")}
                    />
                  ) : null}
                  <div className={cn(sings && "border-t border-hairline-1 pt-md")}>
                    <InPlaceText
                      label={`What is heard in ${part.name}`}
                      font="subhead"
                      color="secondary"
                      multiline
                      among
                      value={directionOf(part.sound)}
                      placeholder="Say what is heard"
                      onSave={save(i, "sound")}
                    />
                  </div>
                </VStack>
              </Card>
            );
          })}
        </VStack>
        {toast}
      </Sheet>
    </>
  );
}
