"use client";

import { isResung } from "@ws/db/contract";
import {
  Button,
  Card,
  CheckGlyph,
  CopyGlyph,
  clock,
  cn,
  GlyphButton,
  HStack,
  InPlaceText,
  ListGlyph,
  PasteGlyph,
  Sheet,
  Text,
  useToast,
  VStack,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { useFlow } from "../../_frame/flow";
import { keepRecorded, pasteParts, recordAgain, setTakePart } from "./actions";
import {
  directionOf,
  isScoreText,
  partText,
  type Score,
  scoreFacts,
  scoreText,
  stretchOf,
} from "./music";
import { PlayPart } from "./part";
import type { Piece, Take } from "./reads";
import { TakeWave } from "./wave";

/**
 * A take read whole, every part's lyrics and music in order, heard from here, and copied as one text to
 * be worked on elsewhere, or a part at a time. What comes back is pasted once, whatever parts it holds,
 * and the draft it makes opens. A draft of the take is what is read, as it is where a part is pointed at. Each
 * is changed where it stands or asked for again as it is, as many as are wanted, and the draft they make
 * opens once this is closed.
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
  const [copied, setCopied] = useState<number | "all" | null>(null);
  const { toast, show } = useToast({ inline: true });
  const drafted = piece.draft && take.changes ? piece.draft : null;
  const score: Score = drafted ?? take.score;
  const copy = (what: number | "all", text: string) =>
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopied(what);
        setTimeout(() => setCopied((now) => (now === what ? null : now)), 1500);
      },
      () => show("Not copied. Select the text instead.", "danger"),
    );
  // A field left for this is saved first, or each would write over the other.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const paste = async (text: string) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await saving.current;
    setBusy(true);
    const refused = await tried(pasteParts(track, take.id, text));
    setBusy(false);
    if (refused) return show(refused, "danger");
    changed.current = false;
    onOpen(false);
    onRead();
  };
  const pasting = useRef(paste);
  pasting.current = paste;
  const takes = open && changeable;
  // From the keyboard too, wherever the focus is: a text of parts is never one field's.
  useEffect(() => {
    if (!takes) return;
    const heard = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (!isScoreText(text)) return;
      e.preventDefault();
      void pasting.current(text);
    };
    document.addEventListener("paste", heard);
    return () => document.removeEventListener("paste", heard);
  }, [takes]);
  const save = (at: number, field: "words" | "sound") =>
    changeable
      ? async (typed: string) => {
          setBusy(true);
          const sent = tried(setTakePart(track, take.id, at, field, typed));
          saving.current = sent;
          const refused = await sent;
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
  // Nothing is recorded from here: the part waits in the draft, where what it costs is agreed to.
  const again = async (at: number, waits: boolean) => {
    setBusy(true);
    const refused = await tried(
      waits ? keepRecorded(track, take.id, "both", at) : recordAgain(track, take.id, at),
    );
    setBusy(false);
    if (refused) show(refused, "danger");
    else changed.current = true;
  };
  // In another voice every sung part is recorded again, and none can be kept back.
  const resung = drafted !== null && isResung(take, drafted);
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
            <div className="w-full">
              <TakeWave take={take} title={title} flush />
            </div>
            {changeable ? (
              <Button
                disabled={busy}
                onClick={() =>
                  void navigator.clipboard.readText().then(paste, () =>
                    // Refused, or a browser that lets only the keyboard paste.
                    show(
                      "The browser did not allow it. Paste from the keyboard instead.",
                      "danger",
                    ),
                  )
                }
              >
                <PasteGlyph aria-hidden />
                Paste
              </Button>
            ) : null}
            <Button
              variant={drafted ? "bordered" : "primary"}
              disabled={busy}
              onClick={() => copy("all", scoreText(title, score, take.seconds))}
            >
              {copied === "all" ? <CheckGlyph aria-hidden /> : <CopyGlyph aria-hidden />}
              {copied === "all" ? "Copied" : "Copy all"}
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
            // Where it is heard in the recording, whatever length a draft would give it.
            const { from, to } = stretchOf(take.parts, i, take.seconds);
            const waits = drafted !== null && !!take.changes?.includes(i);
            return (
              <Card key={from} role="group" aria-label={part.name}>
                <HStack spacing="sm" wrap className="pb-md">
                  <PlayPart take={take} at={i} />
                  {/* On a phone the acts go beneath, or the name breaks a word a line. */}
                  <div className="min-w-1/2 flex-1">
                    <Text as="h3" font="heading">
                      {part.name}
                    </Text>
                    <Text font="subhead" color="tertiary" className="tabular-nums">
                      {clock(from)} to {clock(to)}
                    </Text>
                  </div>
                  <HStack spacing="sm" className="ms-auto">
                    <GlyphButton
                      aria-label={copied === i ? `Copied ${part.name}` : `Copy ${part.name}`}
                      title="Copy"
                      disabled={busy}
                      onClick={() => copy(i, partText(part))}
                    >
                      {copied === i ? <CheckGlyph aria-hidden /> : <CopyGlyph aria-hidden />}
                    </GlyphButton>
                    {changeable && take.keeps && !(waits && resung) ? (
                      <Button
                        size="small"
                        disabled={busy}
                        aria-label={
                          waits ? `Keep ${part.name} as recorded` : `Re-record ${part.name}`
                        }
                        onClick={() => void again(i, waits)}
                      >
                        {waits ? "Keep original" : "Re-record"}
                      </Button>
                    ) : null}
                  </HStack>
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
