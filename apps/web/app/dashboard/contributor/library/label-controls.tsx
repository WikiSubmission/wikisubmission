"use client";

import { CREDIT_ROLE_LABELS, CREDIT_ROLES, type CreditRole } from "@ws/db/contract";
import {
  Button,
  Chip,
  CloseGlyph,
  EmptyState,
  FieldDialog,
  GlyphButton,
  Input,
  PlusGlyph,
  Rail,
  Select,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { tried } from "../../../../lib/dashboard/refusals";
import type { Suggested } from "../../../../lib/suggested";
import { EditOnly } from "../../_frame/edit-access";
import { creditAuthor, searchAuthors, setAuthorRole, uncreditAuthor } from "./actions/authors";
import { filePositionTopic, unfilePositionTopic } from "./actions/positions";
import { fileUnderTopic, searchTopics, unfileTopic } from "./actions/topics";
import type { FirstCredit } from "./actions/works";
import { authorHref, topicHref } from "./links";

type Picked = { error?: string } | { href: string };

/**
 * The kinds of label a record carries, each a record of its own that many share: the topics a
 * work is filed under, the authors it is credited to, and the topics a position belongs to. The
 * same picker and list serve all; only the words and the actions differ, and `work` is the
 * record labeled, a position's id for its topics.
 */
const KINDS = {
  topic: {
    title: "Topics",
    add: "Add a topic",
    find: "Find or name a topic",
    note: "Choose what it is about, or name a new topic.",
    empty: "Not filed under a topic yet.",
    column: "Topic",
    remove: (name: string) => `Take out of ${name}`,
    href: topicHref,
    search: searchTopics,
    file: (work: string, id: string | null, name: string): Promise<Picked> =>
      fileUnderTopic(work, id, name),
    unfile: unfileTopic,
  },
  author: {
    title: "Authors",
    add: "Add an author",
    find: "Find or name an author",
    note: "Choose who made it, or name a new author.",
    empty: "Not credited to an author yet.",
    column: "Author",
    remove: (name: string) => `Take ${name} off the credits`,
    href: authorHref,
    search: searchAuthors,
    file: (work: string, id: string | null, name: string): Promise<Picked> =>
      creditAuthor(work, id, name),
    unfile: uncreditAuthor,
  },
  "position-topic": {
    title: "Topics",
    add: "Add a topic",
    find: "Find or name a topic",
    note: "Choose what it is about, or name a new topic.",
    empty: "Under no topic yet.",
    column: "Topic",
    remove: (name: string) => `Take out of ${name}`,
    href: topicHref,
    search: searchTopics,
    file: (work: string, id: string | null, name: string): Promise<Picked> =>
      filePositionTopic(work, id, name),
    unfile: unfilePositionTopic,
  },
} as const;
export type LabelKind = keyof typeof KINDS;

/**
 * The records of a kind there are, narrowed by the words a moment after the last key and leaving
 * out those already taken; null until the first read, which is every record. Reads only while
 * `live`, as a dialog that is open.
 */
function useLabelSearch(
  kind: LabelKind,
  live: boolean,
  words: string,
  taken: ReadonlyArray<string>,
) {
  const search = KINDS[kind].search;
  const [found, setFound] = useState<Suggested[] | null>(null);
  const ticket = useRef(0);
  const skip = taken.join(",");
  useEffect(() => {
    if (!live) return;
    const mine = ++ticket.current;
    const timer = window.setTimeout(
      async () => {
        const list = await search(words.trim()).catch(() => []);
        if (ticket.current === mine)
          setFound(list.filter((s) => !skip.split(",").includes(s.value)));
      },
      words ? 200 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [live, words, skip, search]);
  return { found, reset: () => setFound(null) };
}

/**
 * A field for the words and, beneath it, the records they find as a row of small pills that
 * scrolls sideways. Words that name no record yet offer it as new; `chosen` is the record picked,
 * or empty for the new one.
 */
function LabelField({
  kind,
  id,
  words,
  setWords,
  found,
  chosen,
  setChosen,
  pending,
  autoFocus = false,
}: {
  kind: LabelKind;
  id?: string;
  words: string;
  setWords: (words: string) => void;
  found: Suggested[] | null;
  chosen: string;
  setChosen: (id: string) => void;
  pending: boolean;
  autoFocus?: boolean;
}) {
  const words_ = KINDS[kind];
  const name = words.trim();
  const fresh = !!name && !found?.some((s) => s.label.toLowerCase() === name.toLowerCase());
  return (
    <>
      <Input
        id={id}
        aria-label={words_.find}
        placeholder={words_.find}
        data-autofocus={autoFocus || undefined}
        autoComplete="off"
        value={words}
        disabled={pending}
        onChange={(e) => {
          setWords(e.target.value);
          setChosen("");
        }}
      />
      <Rail className="-mx-xs gap-xs px-xs" aria-label={words_.title}>
        {fresh ? (
          <Chip size="small" selected={!chosen} disabled={pending} onClick={() => setChosen("")}>
            {`New: ${name}`}
          </Chip>
        ) : null}
        {found === null ? (
          <Text as="span" font="caption" color="secondary" className="h-hit-sm content-center">
            Loading
          </Text>
        ) : (
          found.map((s) => (
            <Chip
              key={s.value}
              size="small"
              selected={chosen === s.value}
              disabled={pending}
              onClick={() => setChosen(chosen === s.value ? "" : s.value)}
            >
              {s.label}
            </Chip>
          ))
        )}
      </Rail>
    </>
  );
}

/** Whether the words name a record the search did not find, which saving makes. */
const namesNew = (words: string, found: Suggested[] | null) => {
  const name = words.trim();
  return !!name && !found?.some((s) => s.label.toLowerCase() === name.toLowerCase());
};

/**
 * Give a work a label: the records there are, narrowed by the words in the field above them.
 * Words that name no record yet offer to add it. Those the work already carries are left out.
 */
export function AddLabel({
  kind,
  work,
  taken = [],
  glyph = false,
}: {
  kind: LabelKind;
  work: string;
  taken?: ReadonlyArray<string>;
  glyph?: boolean;
}) {
  const words_ = KINDS[kind];
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [chosen, setChosen] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { found, reset } = useLabelSearch(kind, open, words, taken);
  const fresh = namesNew(words, found);
  const begin = () => {
    setWords("");
    reset();
    setChosen("");
    setWhy(null);
    setOpen(true);
  };
  return (
    <EditOnly>
      {glyph ? (
        <GlyphButton aria-label={words_.add} onClick={begin}>
          <PlusGlyph />
        </GlyphButton>
      ) : (
        <Button onClick={begin}>{words_.add}</Button>
      )}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={words_.add}
        note={words_.note}
        saveLabel="Add"
        canSave={!!chosen || fresh}
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            const result = await words_
              .file(work, chosen || null, chosen ? "" : words.trim())
              .catch(() => ({ error: "Not added." }));
            if ("error" in result) setWhy(result.error ?? "Not added.");
            else {
              setOpen(false);
              router.refresh();
            }
          })
        }
      >
        <LabelField
          kind={kind}
          words={words}
          setWords={setWords}
          found={found}
          chosen={chosen}
          setChosen={setChosen}
          pending={pending}
          autoFocus
        />
      </FieldDialog>
    </EditOnly>
  );
}

/**
 * Who made a work that is not added yet, picked as a work's own sheet picks its authors, with the
 * capacity they are credited in. Reports the credit as it stands, or null while none is named.
 */
export function CreditPicker({
  id,
  pending,
  onChange,
}: {
  id: string;
  pending: boolean;
  onChange: (credit: FirstCredit | null) => void;
}) {
  const [words, setWords] = useState("");
  const [chosen, setChosen] = useState("");
  const [role, setRole] = useState<CreditRole>("author");
  const { found } = useLabelSearch("author", true, words, []);
  const fresh = namesNew(words, found);
  const label = found?.find((s) => s.value === chosen)?.label;
  useEffect(() => {
    onChange(
      chosen && label
        ? { author: chosen, name: label, role }
        : fresh
          ? { author: null, name: words.trim(), role }
          : null,
    );
  }, [chosen, label, fresh, words, role, onChange]);
  return (
    <>
      <LabelField
        kind="author"
        id={id}
        words={words}
        setWords={setWords}
        found={found}
        chosen={chosen}
        setChosen={setChosen}
        pending={pending}
      />
      <Select
        aria-label="Role"
        className="self-start"
        value={role}
        disabled={pending}
        onChange={(e) => setRole(CREDIT_ROLES.find((r) => r === e.target.value) ?? "author")}
      >
        {CREDIT_ROLES.map((r) => (
          <option key={r} value={r}>
            {CREDIT_ROLE_LABELS[r].one}
          </option>
        ))}
      </Select>
    </>
  );
}

/**
 * The capacity an author is credited in on this work, as the system's pop-up: author, translator,
 * editor or speaker. A choice saves at once. The platform's own select, so a phone opens its own
 * picker, which a menu inside a linked row could not be relied on to take a tap in Safari.
 */
function CreditRoleSelect({
  work,
  author,
  name,
  role,
}: {
  work: string;
  author: string;
  name: string;
  role: CreditRole;
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<CreditRole>(role);
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => setChosen(role), [role]);
  return (
    <span className="inline-flex items-center gap-xs">
      {why ? <Failure why={why} /> : null}
      <Select
        aria-label={`${name}'s role`}
        value={chosen}
        disabled={pending}
        onChange={(e) => {
          const next = CREDIT_ROLES.find((r) => r === e.target.value);
          if (!next || next === chosen) return;
          const prior = chosen;
          setChosen(next);
          start(async () => {
            const error = await tried(setAuthorRole(work, author, next));
            setWhy(error ?? "");
            if (error) setChosen(prior);
            else router.refresh();
          });
        }}
      >
        {CREDIT_ROLES.map((r) => (
          <option key={r} value={r}>
            {CREDIT_ROLE_LABELS[r].one}
          </option>
        ))}
      </Select>
    </span>
  );
}

/**
 * The labels of one kind a work carries, each a row that opens the record, with a quiet x that
 * takes it off the work; an author's row also says the role it is credited in, which it changes
 * there. Empty, the cutout and the way to add one.
 */
export function WorkLabels({
  kind,
  work,
  labels,
}: {
  kind: LabelKind;
  work: string;
  labels: ReadonlyArray<{ id: string; name: string; role?: string | null }>;
}) {
  const words = KINDS[kind];
  const router = useRouter();
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  if (!labels.length)
    return <EmptyState action={<AddLabel kind={kind} work={work} />}>{words.empty}</EmptyState>;
  return (
    <VStack spacing="xs">
      <Table
        label={words.title}
        head={false}
        columns={[
          { key: "name", header: words.column, name: true },
          ...(kind === "author"
            ? [{ key: "role", header: "Role", kind: "control" as const, size: "fit" as const }]
            : []),
          { key: "remove", header: "", kind: "control", size: "fit" },
        ]}
      >
        {labels.map((l) => (
          <TableRow
            key={l.id}
            href={words.href(l.id)}
            cells={{
              name: l.name,
              ...(kind === "author"
                ? {
                    role: (
                      <CreditRoleSelect
                        work={work}
                        author={l.id}
                        name={l.name}
                        role={CREDIT_ROLES.find((r) => r === l.role) ?? "author"}
                      />
                    ),
                  }
                : {}),
              remove: (
                <EditOnly>
                  <GlyphButton
                    aria-label={words.remove(l.name)}
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const error = await tried(words.unfile(work, l.id));
                        setWhy(error ?? "");
                        if (!error) router.refresh();
                      })
                    }
                  >
                    <CloseGlyph />
                  </GlyphButton>
                </EditOnly>
              ),
            }}
          />
        ))}
      </Table>
      {why ? <Failure why={why} /> : null}
    </VStack>
  );
}
