"use client";

import { isResung } from "@ws/db/contract";
import {
  Button,
  Card,
  clock,
  cn,
  EditGlyph,
  GrowingText,
  HStack,
  InPlaceText,
  ListGlyph,
  Segmented,
  SegmentedItem,
  Sheet,
  Text,
  useToast,
  VStack,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { useFlow } from "../../_frame/flow";
import {
  followPart,
  keepRecorded,
  pasteParts,
  recordAgain,
  recordFrom,
  setTakePart,
} from "./actions";
import {
  directionOf,
  type Field,
  isScoreText,
  partText,
  type Score,
  scoreFacts,
  scoreText,
  stretchOf,
} from "./music";
import { AgainFrom, Follows, KeptStart, PartLength, PlayPart } from "./part";
import type { Piece, Take } from "./reads";
import { TakeWave } from "./wave";

type View = "parts" | "text";
const VIEWS = [
  { value: "parts", label: "Parts" },
  { value: "text", label: "Text" },
] as const;

/**
 * A take read whole, every part's lyrics and music in order, heard from here: a card for each, or all
 * of it as one text, to be typed in, taken elsewhere and brought back. A text of parts pasted over the
 * cards is read the same way, whatever parts it holds, and the draft it makes opens. A draft of the take is what is read, as it is where a part is pointed at. Each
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
  const cards = useRef<Array<HTMLElement | null>>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const { toast, show } = useToast({ inline: true });
  const drafted = piece.draft && take.changes ? piece.draft : null;
  const score: Score = drafted ?? take.score;
  const seconds = drafted ? drafted.sections.reduce((sum, s) => sum + s.seconds, 0) : take.seconds;
  const [view, setView] = useState<View>("parts");
  const text = scoreText(title, score, seconds);
  // What was typed over a text that has since changed would put the older one back.
  const [draft, setDraft] = useState<{ over: string; typed: string } | null>(null);
  const typed = draft?.over === text ? draft.typed : text;
  const edited = view === "text" && typed.trim() !== text;
  const copy = (what: number, text: string) =>
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopied(what);
        setTimeout(() => setCopied((now) => (now === what ? null : now)), 1500);
      },
      () => show("Not copied. Select the text instead.", "danger"),
    );
  // A field left for this is saved first, or each would write over the other.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const review = () => {
    changed.current = false;
    onOpen(false);
    onRead();
  };
  /** Reads a text of parts into the draft, which then opens, or stays with the cards. */
  const apply = async (text: string, stay = false) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await saving.current;
    setBusy(true);
    const refused = await tried(pasteParts(track, take.id, text));
    setBusy(false);
    if (refused) return show(refused, "danger");
    setDraft(null);
    if (!stay) return review();
    changed.current = true;
    setView("parts");
  };
  const pasting = useRef(apply);
  pasting.current = apply;
  const takes = open && changeable && view === "parts";
  // Wherever the focus is among the cards: a text of parts is never one field's.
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
  const save = (at: number, field: Field) =>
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
  const from = async (at: number, seconds: number, lines: number | null) => {
    setBusy(true);
    const refused = await tried(recordFrom(track, take.id, at, seconds, lines));
    setBusy(false);
    if (refused) show(refused, "danger");
    else changed.current = true;
  };
  const follow = async (at: number, other: number | null) => {
    setBusy(true);
    const refused = await tried(followPart(track, take.id, at, other));
    setBusy(false);
    if (refused) show(refused, "danger");
    else changed.current = true;
  };
  // In another voice every sung part is recorded again, and none can be kept back.
  const resung = drafted !== null && isResung(take, drafted);
  const name = changeable ? "Edit parts" : "All parts";
  const close = () => {
    onOpen(false);
    if (changed.current && drafted) onRead();
    changed.current = false;
  };
  return (
    <>
      <Button onClick={() => onOpen(true)}>
        {changeable ? <EditGlyph aria-hidden /> : <ListGlyph aria-hidden />}
        {name}
      </Button>
      <Sheet
        open={open}
        onClose={close}
        title={name}
        note={`${scoreFacts(score, seconds).join(", ")}${drafted ? ". With the draft\u2019s changes." : ""}`}
        view={view}
        bar={
          <Segmented aria-label="View" className="self-start">
            {VIEWS.map((v) => (
              <SegmentedItem
                key={v.value}
                as="button"
                disabled={busy}
                selected={v.value === view}
                // Left as a field is, the text is saved.
                onClick={() => (edited ? void apply(typed, true) : setView(v.value))}
              >
                {v.label}
              </SegmentedItem>
            ))}
          </Segmented>
        }
        footer={
          // Pressed from a field, either would go by the words before it was saved.
          <>
            <div className="w-full">
              <TakeWave take={take} title={title} flush />
            </div>
            {changeable && take.keeps && view === "parts" && !resung ? (
              <AgainFrom
                take={take}
                busy={busy}
                onFrom={(at, seconds) => {
                  void from(at, seconds, null);
                  // What is kept is said on its card, which may be out of sight.
                  cards.current[at]?.scrollIntoView({ block: "nearest" });
                }}
              />
            ) : null}
            {drafted || edited ? (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => (edited ? void apply(typed) : review())}
              >
                {edited ? "Save to draft" : "Review draft"}
              </Button>
            ) : null}
          </>
        }
      >
        {view === "text" ? (
          <Card>
            <Text as="div" font="subhead">
              <GrowingText
                aria-label="All parts as text"
                dir="auto"
                value={typed}
                onChange={(typed) => changeable && setDraft({ over: text, typed })}
              />
            </Text>
          </Card>
        ) : (
          // A card for each, so where one part ends and the next begins is seen before it is read.
          <VStack spacing="sm">
            {score.sections.map((part, i) => {
              const sings = part.words.length > 0 || !!take.parts[i]?.words.length;
              // Where it is heard in the recording, whatever length a draft would give it.
              const { from: begins, to: ends } = stretchOf(take.parts, i, take.seconds);
              const waits = drafted !== null && !!take.changes?.includes(i);
              return (
                <Card
                  key={begins}
                  ref={(el: HTMLElement | null) => {
                    cards.current[i] = el;
                  }}
                  role="group"
                  aria-label={part.name}
                >
                  <HStack spacing="sm" wrap className="pb-md">
                    <PlayPart take={take} at={i} />
                    {/* On a phone the acts go beneath, or the name breaks a word a line. */}
                    <div className="min-w-1/2 flex-1">
                      <Text as="h3" font="heading">
                        {part.name}
                      </Text>
                      <HStack spacing="sm" wrap>
                        <Text as="span" font="subhead" color="tertiary" className="tabular-nums">
                          {clock(begins)} to {clock(ends)}
                        </Text>
                        <PartLength
                          part={part}
                          was={take.parts[i]}
                          busy={busy}
                          onSave={save(i, "seconds")}
                        />
                      </HStack>
                    </div>
                    <HStack spacing="xs" className="ms-auto">
                      <Button
                        size="small"
                        aria-label={copied === i ? `Copied ${part.name}` : `Copy ${part.name}`}
                        disabled={busy}
                        onClick={() => copy(i, partText(part, i, score.sections))}
                      >
                        {copied === i ? "Copied" : "Copy"}
                      </Button>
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
                    {drafted ? (
                      <KeptStart
                        part={part}
                        take={take}
                        at={i}
                        busy={busy}
                        onLines={
                          changeable ? (seconds, lines) => void from(i, seconds, lines) : undefined
                        }
                      />
                    ) : null}
                    {resung ? null : (
                      <Follows
                        part={part}
                        take={take}
                        at={i}
                        busy={busy}
                        onFollow={changeable ? (other) => void follow(i, other) : undefined}
                      />
                    )}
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
        )}
        {toast}
      </Sheet>
    </>
  );
}
