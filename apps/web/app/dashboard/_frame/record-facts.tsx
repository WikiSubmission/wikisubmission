"use client";

import { Fact, Facts } from "@ws/ui";
import type { ReactNode } from "react";
import { EditableFact, type EditableKind } from "./editable-fact";

/**
 * One fact of a record on a sheet: its name, what it reads, and, where it may be changed, the
 * field the dialog holds and the check run first. A sheet is a list of these, so a new piece
 * of data is one entry and a key the database's save allows.
 */
export interface RecordField<T> {
  key: string;
  label: string;
  value: (r: T) => string;
  shown?: (r: T) => ReactNode;
  edit?: {
    field: EditableKind | ((r: T) => EditableKind);
    check?: (next: string) => string | null;
  };
  /** The record needs this and has it not yet: the value reads Required, in the danger ink. */
  missing?: (r: T) => boolean;
  /** The value is a row that scrolls sideways, held to the width the name leaves. */
  scrolls?: boolean;
}

/** The facts of one record, each the viewer may change with its glyph and dialog. */
export function RecordFacts<T>({
  label,
  fields,
  record,
  editable,
  save,
  custom,
}: {
  label: string;
  fields: ReadonlyArray<RecordField<T>>;
  record: T;
  editable: boolean;
  save: (key: string, next: string) => Promise<string | null>;
  /** A fact drawn another way, by key: a segmented choice in the row in place of the dialog. */
  custom?: Record<string, ReactNode>;
}) {
  return (
    <Facts label={label}>
      {fields.map((f) => (
        <Fact key={f.key} name={f.label} scrolls={f.scrolls ?? false}>
          {custom?.[f.key] ? (
            custom[f.key]
          ) : f.edit ? (
            <EditableFact
              label={f.label}
              value={f.value(record)}
              shown={f.shown ? String(f.shown(record)) : undefined}
              missing={f.missing?.(record) ?? false}
              editable={editable}
              field={typeof f.edit.field === "function" ? f.edit.field(record) : f.edit.field}
              save={(next) => {
                const refused = f.edit?.check?.(next);
                return refused ? Promise.resolve(refused) : save(f.key, next);
              }}
            />
          ) : (
            (f.shown ?? f.value)(record)
          )}
        </Fact>
      ))}
    </Facts>
  );
}
