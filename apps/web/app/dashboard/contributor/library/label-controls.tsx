"use client";

import { CREDIT_ROLE_LABELS, CREDIT_ROLES, type CreditRole } from "@ws/db/contract";
import {
  Button,
  CloseGlyph,
  EmptyState,
  FieldDialog,
  GlyphButton,
  PlusGlyph,
  Select,
  Table,
  TableRow,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { SuggestField } from "../../../../components/suggest-field";
import { tried } from "../../../../lib/dashboard/refusals";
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
    title: "Credits",
    add: "Add a credit",
    find: "Find or name a person",
    empty: "No credits yet.",
    column: "Name",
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
 * The field that names a label: the words typed, and beneath them the records they match as an
 * option list, as every suggesting field offers them, leaving out those already `taken`. A match
 * chosen is the record; words that name none are a new one. Words typed out in full that match a
 * record's name exactly are that record, so typing never makes a twin of one that exists.
 */
function useLabelField(kind: LabelKind, taken: ReadonlyArray<string>) {
  const search = KINDS[kind].search;
  const [picked, setPicked] = useState({ value: "", shown: "" });
  // Every match offered so far, by name, to resolve words typed out in full.
  const [seen, setSeen] = useState<ReadonlyMap<string, string>>(() => new Map());
  const skip = taken.join(",");
  const suggest = useCallback(
    async (query: string) => {
      const list = (await search(query.trim())).filter((s) => !skip.split(",").includes(s.value));
      setSeen(
        (was) => new Map([...was, ...list.map((s) => [s.label.toLowerCase(), s.value] as const)]),
      );
      return list;
    },
    [search, skip],
  );
  const name = picked.shown.trim();
  // A suggestion chosen puts its id in the value and its name in the field.
  const chosen =
    picked.value !== picked.shown ? picked.value : (seen.get(name.toLowerCase()) ?? "");
  return {
    picked,
    setPicked,
    suggest,
    name,
    chosen,
    reset: () => setPicked({ value: "", shown: "" }),
  };
}

/**
 * Give a work a label: a suggesting field over the records there are, leaving out those the work
 * already carries. Words that name no record add it.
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
  /** The small form, with the plus leading the label, for a group's action beneath its list. */
  glyph?: boolean;
}) {
  const words_ = KINDS[kind];
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const field = useLabelField(kind, taken);
  const begin = () => {
    field.reset();
    setWhy(null);
    setOpen(true);
  };
  return (
    <EditOnly>
      {glyph ? (
        <Button size="small" onClick={begin}>
          <PlusGlyph aria-hidden />
          {words_.add}
        </Button>
      ) : (
        <Button onClick={begin}>{words_.add}</Button>
      )}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={words_.add}
        saveLabel="Add"
        canSave={!!field.name}
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            const result = await words_
              .file(work, field.chosen || null, field.chosen ? "" : field.name)
              .catch(() => ({ error: "Not added." }));
            if ("error" in result) setWhy(result.error ?? "Not added.");
            else {
              setOpen(false);
              router.refresh();
            }
          })
        }
      >
        <SuggestField
          label={words_.find}
          placeholder={words_.find}
          value={field.picked.value}
          shown={field.picked.shown}
          disabled={pending}
          suggest={field.suggest}
          onChange={field.setPicked}
        />
      </FieldDialog>
    </EditOnly>
  );
}

/**
 * Who made a work that is not added yet, picked as a work's own sheet picks its credits, with the
 * capacity they are credited in. Reports the credit as it stands, or null while none is named.
 */
export function CreditPicker({
  pending,
  onChange,
}: {
  pending: boolean;
  onChange: (credit: FirstCredit | null) => void;
}) {
  const [role, setRole] = useState<CreditRole>("author");
  const field = useLabelField("author", []);
  const { chosen, name } = field;
  useEffect(() => {
    onChange(chosen ? { author: chosen, name, role } : name ? { author: null, name, role } : null);
  }, [chosen, name, role, onChange]);
  return (
    <>
      <SuggestField
        label={KINDS.author.find}
        placeholder={KINDS.author.find}
        value={field.picked.value}
        shown={field.picked.shown}
        disabled={pending}
        suggest={field.suggest}
        onChange={field.setPicked}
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
