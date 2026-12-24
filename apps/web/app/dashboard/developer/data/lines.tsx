"use client";

import { InPlaceText, Text } from "@ws/ui";
import type { QuranKey, QuranTable } from "../../../../lib/dashboard/quran-data";
import { tried } from "../../../../lib/dashboard/refusals";
import { FlowProse, useFlow } from "../../_frame/flow";
import { saveQuranText } from "../../_frame/quran-actions";

/** One stored field: where it is kept, what it is called, how its words are set, and the words. */
export interface StoredText {
  table: QuranTable;
  rowKey: QuranKey;
  column: string;
  label: string;
  lang: string;
  value: string;
}

const saving = (t: StoredText) => (next: string) =>
  saveQuranText(t.table, t.rowKey, t.column, t.value, next);

/** Words read as they are in the book, and corrected where they stand. */
export function StoredProse({
  text,
  font = "body",
  adds,
}: {
  text: StoredText;
  font?: "body" | "reading" | "arabic";
  /** What it says while there is none: "Add a footnote". */
  adds?: string;
}) {
  return (
    <div lang={text.lang}>
      <FlowProse
        key={text.column}
        label={text.label}
        value={text.value}
        font={font}
        {...(adds ? { placeholder: adds } : {})}
        save={saving(text)}
      />
    </div>
  );
}

/** Short stored words, one under another, each beside its name and corrected where it stands. */
export function StoredLines({ texts }: { texts: StoredText[] }) {
  const { editable, say } = useFlow();
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-md gap-y-md">
      {texts.map((t) => (
        <div key={t.column} className="contents">
          <Text as="dt" font="subhead" color="secondary">
            {t.label}
          </Text>
          <dd lang={t.lang} className="min-w-0">
            <InPlaceText
              label={t.label}
              value={t.value}
              font="body"
              multiline
              among
              placeholder="Add"
              onSave={
                editable
                  ? async (next) => {
                      const why = await tried(saving(t)(next));
                      if (why) say(why, "danger");
                      return why;
                    }
                  : undefined
              }
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}
