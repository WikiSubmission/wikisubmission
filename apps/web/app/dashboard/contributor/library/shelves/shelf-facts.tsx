"use client";

import {
  type Row,
  SHELF_CARD_LINES,
  SHELF_VISIBILITIES,
  type ShelfCardLine,
  type ShelfVisibility,
} from "@ws/db";
import { useRouter } from "next/navigation";
import { RecordFacts, type RecordField } from "../../../_frame/record-facts";
import { renameAuthor } from "../actions/authors";
import { saveShelf } from "../actions/shelves";
import { renameTopic } from "../actions/topics";
import { SORT_LABELS } from "./sorts";

/** A shelf's visibility as the choice names it. */
const VISIBILITY_LABELS: Record<ShelfVisibility, string> = {
  visible: "Visible",
  reduced: "Reduced visibility",
  hidden: "Not visible",
};

/** A shelf's visibility as its fact says it. */
const VISIBILITY_VALUES: Record<ShelfVisibility, string> = {
  visible: "Visible",
  reduced: "Reduced",
  hidden: "Not visible",
};

/** What a shelf's cards say under a title, as the choice names it (`SHELF_CARD_LINES`). */
const CARD_LINE_LABELS: Record<ShelfCardLine, string> = {
  auto: "Automatic",
  author: "Author",
  date: "Date",
  publisher: "Publisher",
  kind: "Kind",
  none: "Title only",
};

const SHELF_FIELDS: Array<RecordField<Row<"library_shelves">>> = [
  {
    key: "title",
    label: "Name",
    value: (s) => s.title,
    edit: { field: { kind: "text", maxLength: 200 } },
  },
  {
    key: "description",
    label: "About",
    value: (s) => s.description,
    shown: (s) => s.description || "Not given",
    edit: { field: { kind: "paragraph", maxLength: 2000 } },
  },
  {
    key: "sort",
    label: "Order",
    value: (s) => s.sort,
    shown: (s) => SORT_LABELS[s.sort] ?? s.sort,
    edit: {
      field: {
        kind: "choice",
        options: Object.entries(SORT_LABELS).map(([value, label]) => ({ value, label })),
      },
    },
  },
  {
    key: "visibility",
    label: "Visibility",
    value: (s) => s.visibility,
    shown: (s) => VISIBILITY_VALUES[s.visibility as ShelfVisibility] ?? s.visibility,
    edit: {
      field: {
        kind: "choice",
        options: SHELF_VISIBILITIES.map((value) => ({ value, label: VISIBILITY_LABELS[value] })),
      },
    },
  },
  {
    key: "card_line",
    label: "Cards",
    value: (s) => s.card_line,
    shown: (s) => CARD_LINE_LABELS[s.card_line as ShelfCardLine] ?? s.card_line,
    edit: {
      field: {
        kind: "choice",
        options: SHELF_CARD_LINES.map((value) => ({ value, label: CARD_LINE_LABELS[value] })),
      },
    },
  },
];

/**
 * A shelf's facts: its name, what it holds, how it sorts its works, where the Library's
 * browsing surfaces show it, and what its works' cards say under their titles (Automatic works
 * it out from each record; a series on Automatic takes its section's choice). Its place is
 * dragged on the board.
 */
export function ShelfFacts({ shelf }: { shelf: Row<"library_shelves"> }) {
  const router = useRouter();
  return (
    <RecordFacts
      label="Shelf"
      fields={SHELF_FIELDS}
      record={shelf}
      editable
      save={async (key, next) => {
        const why = await saveShelf(shelf.id, shelf.revision, key, next);
        if (!why) router.refresh();
        return why;
      }}
    />
  );
}

const TOPIC_FIELDS: Array<RecordField<Row<"library_topics">>> = [
  {
    key: "title",
    label: "Name",
    value: (t) => t.title,
    edit: { field: { kind: "text", maxLength: 500 } },
  },
];

export function TopicFacts({ topic }: { topic: Row<"library_topics"> }) {
  const router = useRouter();
  return (
    <RecordFacts
      label="Topic"
      fields={TOPIC_FIELDS}
      record={topic}
      editable
      save={async (_key, next) => {
        const why = await renameTopic(topic.id, topic.revision, next);
        if (!why) router.refresh();
        return why;
      }}
    />
  );
}

const AUTHOR_FIELDS: Array<RecordField<Row<"library_authors">>> = [
  {
    key: "name",
    label: "Name",
    value: (a) => a.name,
    edit: { field: { kind: "text", maxLength: 500 } },
  },
];

export function AuthorFacts({ author }: { author: Row<"library_authors"> }) {
  const router = useRouter();
  return (
    <RecordFacts
      label="Author"
      fields={AUTHOR_FIELDS}
      record={author}
      editable
      save={async (_key, next) => {
        const why = await renameAuthor(author.id, author.revision, next);
        if (!why) router.refresh();
        return why;
      }}
    />
  );
}
