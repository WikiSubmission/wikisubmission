"use client";

import {
  Button,
  FieldDialog,
  Input,
  Option,
  OptionList,
  Table,
  TableRow,
  TextArea,
  VStack,
} from "@ws/ui";
import { useId, useState, useTransition } from "react";
import { Failure } from "../../../../../components/failure";
import { tried } from "../../../../../lib/dashboard/refusals";
import { Labeled } from "../../../_frame/compose";
import { useDragOrder } from "../../../_frame/drag-order";
import { orderFeatures, removeFeature, saveFeature } from "../actions";
import {
  DEFAULT_SYMBOL,
  type Feature,
  type FeatureDraft,
  MAX_FEATURE_BODY,
  MAX_FEATURE_TITLE,
  MAX_FEATURES,
  SYMBOLS,
} from "../fields";

const FRESH: FeatureDraft = { title: "", body: "", symbol: "", picture: "", leads: "" };

const draftOf = (f: Feature): FeatureDraft => ({
  title: f.title,
  body: f.body,
  symbol: f.symbol,
  picture: f.image_url ?? "",
  leads: f.href ?? "",
});

/**
 * An edition's features as a table, in the order the apps draw them, dragged into place by their
 * grips: each row opens its dialog (its name, its line, for the iPhone app its symbol with the
 * app's usual ones beneath, a picture's address and the page it opens), where it is also removed; the pill adds
 * one, in the cutout while there are none and beneath the table after, until the edition is full.
 */
export function FeatureList({
  edition,
  features,
  editable,
  symbols,
}: {
  edition: string;
  features: Feature[];
  editable: boolean;
  /** Whether the edition's app draws a symbol; Android draws its own mark instead. */
  symbols: boolean;
}) {
  const ids = useId();
  // The feature the dialog holds: one of the edition's, a new one (null), or closed (undefined).
  const [editing, setEditing] = useState<Feature | null | undefined>(undefined);
  const [draft, setDraft] = useState<FeatureDraft>(FRESH);
  const [why, setWhy] = useState<string | null>(null);
  // Removing asks first, in a card of its own over the feature's.
  const [removing, setRemoving] = useState(false);
  const [pending, start] = useTransition();
  const order = useDragOrder(features, {
    shape: features.map((f) => `${f.id}:${f.title}`).join("|"),
    name: (f) => f.title,
    save: (next) => orderFeatures(edition, next),
  });
  const draggable = editable && features.length > 1;
  const open = (f: Feature | null) => {
    setDraft(f ? draftOf(f) : FRESH);
    setWhy(null);
    setEditing(f);
  };
  const set = (key: keyof FeatureDraft) => (value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const settle = (work: Promise<string | null>) =>
    start(async () => {
      const failed = await tried(work);
      setWhy(failed);
      if (!failed) {
        setRemoving(false);
        setEditing(undefined);
      }
    });
  const was = editing ? draftOf(editing) : FRESH;
  const changed = (Object.keys(draft) as Array<keyof FeatureDraft>).some(
    (k) => draft[k].trim() !== was[k],
  );
  const pill =
    editable && features.length < MAX_FEATURES ? (
      <Button onClick={() => open(null)}>Add a feature</Button>
    ) : null;
  return (
    <VStack spacing="xs" alignment="leading">
      {features.length ? pill : null}
      <Table
        label="Features"
        columns={[
          ...(draggable ? [{ key: "grip", header: "", kind: "control" as const }] : []),
          { key: "name", header: "Feature" },
          { key: "line", header: "Line", size: "flex", wide: true },
          { key: "opens", header: "Opens", kind: "mono", size: "fit", wide: true },
        ]}
        empty="No features yet."
        emptyAction={pill}
      >
        {order.ordered.map((f) => (
          <TableRow
            key={f.id}
            {...(editable ? { onSelect: () => open(f) } : {})}
            selected={order.landing(f.id)}
            {...(order.dragging === f.id ? { className: "opacity-disabled" } : {})}
            rowProps={draggable ? order.target(f.id) : {}}
            cells={{
              ...(draggable ? { grip: order.grip(f) } : {}),
              name: f.title,
              line: f.body,
              opens: f.href ?? "",
            }}
          />
        ))}
      </Table>
      {order.why ? <Failure why={order.why} /> : null}
      <FieldDialog
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
        title={editing ? "Feature" : "Add a feature"}
        busy={pending}
        error={why}
        saveLabel={editing ? "Save" : "Add"}
        canSave={Boolean(draft.title.trim() && draft.body.trim()) && changed}
        onSave={() => settle(saveFeature(edition, editing?.id ?? null, draft))}
        onRemove={editing ? () => setRemoving(true) : undefined}
      >
        <VStack spacing="md">
          <Labeled id={`${ids}-name`} label="Name">
            <Input
              id={`${ids}-name`}
              data-autofocus
              value={draft.title}
              maxLength={MAX_FEATURE_TITLE}
              placeholder="Prayer direction"
              disabled={pending}
              onChange={(e) => set("title")(e.target.value)}
            />
          </Labeled>
          <Labeled id={`${ids}-line`} label="Line">
            <TextArea
              id={`${ids}-line`}
              value={draft.body}
              maxLength={MAX_FEATURE_BODY}
              placeholder="The compass finds north at once."
              disabled={pending}
              onChange={(e) => set("body")(e.target.value.replace(/[\r\n]+/g, " "))}
            />
          </Labeled>
          {symbols ? (
            <Labeled id={`${ids}-symbol`} label="Symbol">
              <VStack spacing="xs">
                <Input
                  id={`${ids}-symbol`}
                  value={draft.symbol}
                  maxLength={60}
                  placeholder={DEFAULT_SYMBOL}
                  disabled={pending}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  onChange={(e) => set("symbol")(e.target.value)}
                />
                <OptionList aria-label="Symbols the iPhone app uses">
                  {SYMBOLS.map((s) => (
                    <Option
                      key={s.name}
                      title={s.about}
                      subtitle={s.name}
                      selected={draft.symbol.trim() === s.name}
                      disabled={pending}
                      onClick={() => set("symbol")(s.name)}
                    />
                  ))}
                </OptionList>
              </VStack>
            </Labeled>
          ) : null}
          <Labeled id={`${ids}-picture`} label="Picture">
            <Input
              id={`${ids}-picture`}
              type="url"
              value={draft.picture}
              maxLength={500}
              placeholder="https://"
              disabled={pending}
              autoComplete="off"
              onChange={(e) => set("picture")(e.target.value)}
            />
          </Labeled>
          <Labeled id={`${ids}-opens`} label="Opens">
            <Input
              id={`${ids}-opens`}
              value={draft.leads}
              maxLength={300}
              placeholder="/practices"
              disabled={pending}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => set("leads")(e.target.value)}
            />
          </Labeled>
        </VStack>
      </FieldDialog>
      <FieldDialog
        open={removing && Boolean(editing)}
        onClose={() => setRemoving(false)}
        title="Remove feature"
        note={editing ? `${editing.title} will be gone from the edition.` : ""}
        destructive
        busy={pending}
        error={why}
        saveLabel="Remove"
        onSave={() => (editing ? settle(removeFeature(editing.id)) : undefined)}
      />
    </VStack>
  );
}
