"use client";

import { COMMUNITY_ID } from "@ws/db";
import { Chip, EditGlyph, FieldDialog, GlyphButton, Input, PlusGlyph, Rail, UI_COPY } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { tried } from "../../../../../../lib/dashboard/refusals";
import { changeCommunityId, removeCommunityId, setCommunityAliases } from "../../actions/community";

/**
 * The dialog that stands open: the id's field, a new other id's, one other id's, its removal, or
 * the removal of the id itself, which another then takes the place of.
 */
type Open =
  | { kind: "id" }
  | { kind: "add" }
  | { kind: "other"; alias: string }
  | { kind: "remove"; alias: string }
  | { kind: "replace"; by: string };

/**
 * A community's ids as a fact, one row that scrolls sideways where the ids outrun it, so none
 * breaks: for a developer Add, first so it is in sight before the row scrolls (as `Ways` has it),
 * and a plus alone, since its word left a phone no room for the id;
 * the id, which is its address, in plain text; then the other ids that open it too (`aliases`) as
 * pills; and the pencil, which stays at the row's end. A changed id keeps the
 * old one among the others, so a link made to the old address goes on working and nothing has to
 * be added by hand; Add gives it one more. A pill opens its id, which can be made the community's
 * id, the two changing places, or removed, which asks first since its address then opens nothing.
 * The id itself is removed the same way from its own dialog, once there is another to take its
 * place: the first of the others, as the question says.
 * One dialog at a time, as the ways to reach are set (`Ways`).
 */
export function IdFact({
  id,
  aliases,
  canChange,
}: {
  id: string;
  aliases: readonly string[];
  canChange: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [typed, setTyped] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const next = typed.trim().toLowerCase();
  const begin = (to: Open, text = "") => {
    setTyped(text);
    setWhy(null);
    setOpen(to);
  };
  // The id changed, to a new one or to one of the others, which keeps it among the others or, as
  // it is removed, does not; the sheet moves to its new address.
  const change = (to: string, by = changeCommunityId) =>
    start(async () => {
      const done = await by(id, to).catch(() => ({ error: "Not changed." }));
      if ("error" in done) return setWhy(done.error);
      setOpen(null);
      router.replace(done.href);
    });
  const keep = (list: readonly string[]) =>
    start(async () => {
      const failed = await tried(setCommunityAliases(id, [...list]));
      setWhy(failed);
      if (!failed) setOpen(null);
    });
  const field = (
    <Input
      data-autofocus
      aria-label="ID"
      placeholder="melbourne"
      value={typed}
      maxLength={32}
      disabled={pending}
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      onChange={(e) => setTyped(e.target.value)}
    />
  );
  const [heir] = aliases;
  return (
    <>
      <Rail className="gap-xs">
        {canChange ? (
          <GlyphButton
            variant="glass"
            aria-label="Add an ID"
            title="Add an ID"
            disabled={pending}
            onClick={() => begin({ kind: "add" })}
          >
            <PlusGlyph />
          </GlyphButton>
        ) : null}
        <span className="shrink-0 whitespace-nowrap px-xs">{id}</span>
        {aliases.map((alias) => (
          <Chip
            key={alias}
            aria-label={`Other ID, ${alias}`}
            disabled={pending}
            {...(canChange ? { onClick: () => begin({ kind: "other", alias }) } : {})}
          >
            {alias}
          </Chip>
        ))}
      </Rail>
      {canChange ? (
        <GlyphButton
          aria-label={`${UI_COPY.edit} id`}
          className="records-edit ms-auto"
          onClick={() => begin({ kind: "id" }, id)}
        >
          <EditGlyph />
        </GlyphButton>
      ) : null}
      {open?.kind === "id" ? (
        <FieldDialog
          open
          onClose={() => setOpen(null)}
          title="ID"
          note={
            next && next !== id
              ? `The community's address becomes /communities/${next}. /communities/${id} keeps opening it.`
              : `The community's address is /communities/${id}.`
          }
          onSave={() => change(next)}
          canSave={next !== id && COMMUNITY_ID.test(next)}
          busy={pending}
          error={why}
          onRemove={heir ? () => begin({ kind: "replace", by: heir }) : undefined}
        >
          {field}
        </FieldDialog>
      ) : null}
      {open?.kind === "add" ? (
        <FieldDialog
          open
          onClose={() => setOpen(null)}
          title="Add an ID"
          note={
            COMMUNITY_ID.test(next)
              ? `/communities/${next} will open this community too.`
              : "One more address that opens this community."
          }
          onSave={() => keep([...aliases, next])}
          canSave={COMMUNITY_ID.test(next) && next !== id && !aliases.includes(next)}
          busy={pending}
          error={why}
        >
          {field}
        </FieldDialog>
      ) : null}
      {open?.kind === "other" ? (
        <FieldDialog
          open
          onClose={() => setOpen(null)}
          title={open.alias}
          note={`/communities/${open.alias} opens this community. As its ID it changes places with ${id}.`}
          saveLabel="Use as ID"
          onSave={() => change(open.alias)}
          busy={pending}
          error={why}
          onRemove={() => begin({ kind: "remove", alias: open.alias })}
        />
      ) : null}
      {open?.kind === "remove" ? (
        <FieldDialog
          open
          onClose={() => setOpen(null)}
          title="Remove ID"
          note={`/communities/${open.alias} will open nothing.`}
          destructive
          saveLabel="Remove"
          onSave={() => keep(aliases.filter((a) => a !== open.alias))}
          busy={pending}
          error={why}
        />
      ) : null}
      {open?.kind === "replace" ? (
        <FieldDialog
          open
          onClose={() => setOpen(null)}
          title="Remove ID"
          note={`/communities/${id} will open nothing. The ID becomes ${open.by}.`}
          destructive
          saveLabel="Remove"
          onSave={() => change(open.by, removeCommunityId)}
          busy={pending}
          error={why}
        />
      ) : null}
    </>
  );
}
