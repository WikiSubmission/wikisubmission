"use client";

import {
  BrandGlyph,
  Button,
  Chip,
  FieldDialog,
  GlobeGlyph,
  Input,
  MailGlyph,
  PhoneGlyph,
  PlusGlyph,
  Rail,
  Segmented,
  SegmentedItem,
  VStack,
} from "@ws/ui";
import { type ReactNode, useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import {
  phoneCountry,
  phoneKept,
  phoneStart,
  phoneTyping,
} from "../../../../lib/communities/phones";
import { tried } from "../../../../lib/dashboard/refusals";
import { useEditAccess } from "../../_frame/edit-access";
import type { RecordField } from "../../_frame/record-facts";
import { instagramHandle, websiteKept } from "./fields";

/** Each way's mark: the handset for a number, the envelope, the brands' own, a globe for a site. */
const MARK: Record<string, ReactNode> = {
  phone: <PhoneGlyph />,
  email: <MailGlyph />,
  instagram: <BrandGlyph brand="instagram" />,
  discord: <BrandGlyph brand="discord" />,
  website: <GlobeGlyph />,
};

/** What a way's pill reads: the handle with its @, anything else as it is kept. */
const saidOf = (key: string, value: string): string =>
  key === "instagram" && value ? `@${value.replace(/^@/, "")}` : value;

/** A way named in a sentence: the brands keep their capitals, the others are common nouns. */
const named = (w: { key: string; label: string }) =>
  w.key === "instagram" || w.key === "discord" ? w.label : w.label.toLowerCase();

/** The title of the dialog that adds a way, where it is the only one left to add. */
const ADDING: Record<string, string> = {
  phone: "Add a phone number",
  email: "Add an email",
  instagram: "Add Instagram",
  discord: "Add Discord",
  website: "Add a website",
};

const PLACEHOLDER: Record<string, string> = {
  email: "name@example.com",
  discord: "username",
  instagram: "handle",
  website: "example.org",
};

/**
 * A record's ways to be reached (a contact's, a place's) as one row of pills, each its mark and
 * what it reads, scrolling sideways where they outrun the row rather than wrapping, so the row
 * keeps its height and its name stays level with it. A pill opens its field to change it, with
 * Remove at the dialog's foot, which asks before it takes the way off, and Add, first in the row
 * so it is in sight before the row scrolls, opens the field at once, with the ways it does not
 * have yet as a choice above it. One dialog, not a menu that hands off to one: a
 * sheet opened from a menu's tap never showed on iOS. A phone field starts with the calling code
 * of `country` (the community's), formats the number as it is typed, and keeps it international.
 */
export function Ways<T>({
  record,
  ways,
  save,
  country,
}: {
  record: T;
  /** The ways the record keeps, each a field with its check. */
  ways: ReadonlyArray<RecordField<T>>;
  save: (key: string, next: string) => Promise<string | null>;
  /** The community's country, two letters, whose calling code a phone number takes. */
  country?: string | null | undefined;
}) {
  type Way = RecordField<T>;
  const said = (key: string, r: T) => saidOf(key, ways.find((w) => w.key === key)?.value(r) ?? "");
  const [open, setOpen] = useState<{ way: Way; fresh: boolean } | null>(null);
  // The way whose removal is being asked about, in its own dialog over the field's.
  const [removing, setRemoving] = useState<Way | null>(null);
  const [draft, setDraft] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const code = phoneCountry(country);
  const has = ways.filter((w) => said(w.key, record));
  const missing = ways.filter((w) => !said(w.key, record));
  const begin = (way: Way, fresh: boolean) => {
    setWhy(null);
    setDraft(
      !fresh
        ? way.key === "phone"
          ? phoneTyping(way.value(record), code)
          : way.value(record)
        : way.key === "phone"
          ? phoneStart(code)
          : "",
    );
    setOpen({ way, fresh });
  };
  // A number is kept international, its code the community's where none was typed; a pasted
  // Instagram link keeps its handle; a site typed without its scheme takes https.
  const kept = (way: Way, raw: string) =>
    way.key === "phone"
      ? (phoneKept(raw, code) ?? raw.trim())
      : way.key === "instagram"
        ? instagramHandle(raw)
        : way.key === "website"
          ? websiteKept(raw)
          : raw.trim();
  const commit = (way: Way, next: string) =>
    start(async () => {
      const refused = way.edit?.check?.(next) ?? null;
      const failed = refused ?? (await tried(save(way.key, next)));
      setWhy(failed);
      if (!failed) setOpen(null);
    });
  const takeOff = (way: Way) =>
    start(async () => {
      const failed = await tried(save(way.key, ""));
      setWhy(failed);
      if (!failed) {
        setRemoving(null);
        setOpen(null);
      }
    });

  const next = open ? kept(open.way, draft) : "";
  // Read only where the viewer holds no grant for this part (`EditGate`): the ways stand as chips
  // that change nothing.
  const editsHere = useEditAccess();
  return (
    <VStack spacing="xs" className="w-full min-w-0">
      <Rail className="w-full gap-xs">
        {editsHere && missing[0] ? (
          // At the pills' own height, so the row's capsules stand level.
          <Button disabled={pending} onClick={() => missing[0] && begin(missing[0], true)}>
            <PlusGlyph aria-hidden />
            Add
          </Button>
        ) : null}
        {has.map((w) => (
          <Chip
            key={w.key}
            aria-label={`Change ${named(w)}, ${said(w.key, record)}`}
            disabled={pending}
            {...(editsHere ? { onClick: () => begin(w, false) } : {})}
          >
            <span aria-hidden>{MARK[w.key]}</span>
            {said(w.key, record)}
          </Chip>
        ))}
      </Rail>
      {why && !open ? <Failure why={why} /> : null}
      {removing ? (
        <FieldDialog
          open
          onClose={() => {
            setWhy(null);
            setRemoving(null);
          }}
          title={`Remove ${named(removing)}`}
          note={said(removing.key, record)}
          destructive
          saveLabel="Remove"
          onSave={() => takeOff(removing)}
          busy={pending}
          error={why}
        />
      ) : null}
      {open && !removing ? (
        <FieldDialog
          open
          onClose={() => setOpen(null)}
          title={
            open.fresh
              ? missing.length > 1
                ? "Add a way to reach"
                : (ADDING[open.way.key] ?? open.way.label)
              : open.way.label
          }
          onSave={() => commit(open.way, next)}
          canSave={Boolean(next) && next !== open.way.value(record)}
          busy={pending}
          error={why}
          onRemove={
            open.fresh
              ? undefined
              : () => {
                  setWhy(null);
                  setRemoving(open.way);
                }
          }
        >
          {open.fresh && missing.length > 1 ? (
            <Segmented aria-label="Way to reach" disabled={pending}>
              {missing.map((w) => (
                <SegmentedItem
                  key={w.key}
                  as="button"
                  selected={open.way.key === w.key}
                  onClick={() => begin(w, true)}
                >
                  {w.label}
                </SegmentedItem>
              ))}
            </Segmented>
          ) : null}
          <Input
            aria-label={open.way.label}
            data-autofocus
            value={draft}
            type={
              open.way.key === "email"
                ? "email"
                : open.way.key === "phone"
                  ? "tel"
                  : open.way.key === "website"
                    ? "url"
                    : "text"
            }
            placeholder={
              open.way.key === "phone"
                ? `${phoneStart(code) || "+1 "}555 0100`
                : (PLACEHOLDER[open.way.key] ?? "")
            }
            disabled={pending}
            onChange={(e) => {
              const raw = e.target.value;
              // Formatted as it grows; a deletion is left as it is, so a space or a bracket the
              // formatter put in can be deleted past.
              setDraft(
                open.way.key === "phone" && raw.length > draft.length
                  ? phoneTyping(raw, code)
                  : raw,
              );
            }}
          />
        </FieldDialog>
      ) : null}
    </VStack>
  );
}
