"use client";
import {
  Button,
  ButtonLink,
  Checkbox,
  Chip,
  HStack,
  Input,
  Select,
  Sheet,
  Text,
  TextArea,
  VStack,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { browserAuth } from "../../../../lib/auth/client";
import { useEditAccess } from "../../_frame/edit-access";
import { useLeave, useUnsaved } from "../../_frame/unsaved";
import {
  type Asset,
  accept,
  archiveFields,
  BUCKET,
  fields,
  kinds,
  media,
  missing,
  origins,
  rights,
  states,
  tags,
  terms,
} from "./studio";

function Preview({ item }: { item: Asset }) {
  const [url, setUrl] = useState("");
  const [download, setDownload] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    const bucket = browserAuth().storage.from(BUCKET);
    Promise.all([
      bucket.createSignedUrl(item.id, 900),
      bucket.createSignedUrl(item.id, 900, { download: item.filename }),
    ]).then(([preview, file]) => {
      if (!current) return;
      if (preview.error || file.error) setFailed(true);
      else {
        setUrl(preview.data.signedUrl);
        setDownload(file.data.signedUrl);
      }
    });
    return () => {
      current = false;
    };
  }, [item]);
  if (!url)
    return <Text color="secondary">{failed ? "Could not open this file." : "Opening file"}</Text>;
  return (
    <VStack spacing="sm">
      {item.mime?.startsWith("image/") ? (
        // biome-ignore lint/performance/noImgElement: Private originals must not enter the image optimizer cache.
        <img className="w-full rounded-card" alt={item.title} src={url} />
      ) : null}
      {item.mime?.startsWith("video/") ? (
        // biome-ignore lint/a11y/useMediaCaption: Contributors preview the original before describing it.
        <video
          className="w-full rounded-card"
          controls
          playsInline
          preload="metadata"
          aria-label={item.title}
          src={url}
        />
      ) : null}
      {item.mime?.startsWith("audio/") ? (
        // biome-ignore lint/a11y/useMediaCaption: Contributors preview the original before describing it.
        <audio className="w-full" controls preload="metadata" aria-label={item.title} src={url} />
      ) : null}
      <HStack>
        <ButtonLink href={download} download={item.filename}>
          Download original
        </ButtonLink>
      </HStack>
    </VStack>
  );
}

export function Editor({
  item,
  close,
  saved,
  resume,
}: {
  item: Asset;
  close: () => void;
  saved: () => void;
  resume: ((file: File) => void) | undefined;
}) {
  const editable = useEditAccess();
  const leave = useLeave();
  const input = useRef<HTMLInputElement>(null);
  const [a, set] = useState(item);
  const [lists, setLists] = useState({
    subjects: item.subjects.join(", "),
    themes: item.themes.join(", "),
    moods: item.moods.join(", "),
    uses: item.uses.join(", "),
  });
  const [known, setKnown] = useState<Record<string, string[]>>({});
  useEffect(() => {
    if (!editable) return;
    const controller = new AbortController();
    void browserAuth()
      .rpc("studio_tags")
      .abortSignal(controller.signal)
      .then(({ data }) => {
        if (data)
          setKnown(
            Object.fromEntries(
              Object.keys(tags).map((key) => [
                key,
                data.filter((t) => t.category === key).map((t) => t.label),
              ]),
            ),
          );
      });
    return () => controller.abort();
  }, [editable]);
  function changeTags(k: keyof typeof tags, text: string) {
    setLists({ ...lists, [k]: text });
    set({ ...a, [k]: terms(text) });
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = a !== item;
  useUnsaved(dirty);
  const disabled = !editable || busy;
  const details = typeof a.details === "object" && !Array.isArray(a.details) ? a.details : {};
  const needs = missing(a);
  const choices = (
    label: string,
    key: "medium" | "kind" | "origin" | "rights" | "state",
    options: Record<string, string>,
  ) => (
    <VStack as="label" spacing="xs">
      <Text font="caption" color="secondary">
        {label}
      </Text>
      <Select
        size="large"
        disabled={disabled}
        value={a[key]}
        onChange={(e) =>
          set({ ...a, [key]: e.target.value, ...(key === "medium" ? { kind: "" } : {}) })
        }
      >
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
    </VStack>
  );
  const field = (
    label: string,
    key: "title" | "credit" | "source" | "description" | "terms",
    long = false,
  ) => {
    const Control = long ? TextArea : Input;
    return (
      <VStack as="label" spacing="xs">
        <Text font="caption" color="secondary">
          {label}
        </Text>
        <Control
          disabled={disabled}
          value={a[key]}
          maxLength={key === "title" ? 200 : 4000}
          onChange={(e) => set({ ...a, [key]: e.target.value })}
        />
      </VStack>
    );
  };
  async function save() {
    setBusy(true);
    const { error } = await browserAuth().rpc("save_studio_asset", {
      p_id: item.id,
      p_updated: item.updated_at,
      p_title: a.title,
      p_medium: a.medium,
      p_kind: a.kind,
      p_description: a.description,
      p_credit: a.credit,
      p_source: a.source,
      p_origin: a.origin,
      p_terms: a.terms,
      p_rights: a.rights,
      p_archival: a.archival,
      p_state: a.state,
      p_details: a.details,
      p_subjects: a.subjects,
      p_themes: a.themes,
      p_moods: a.moods,
      p_uses: a.uses,
    });
    setBusy(false);
    if (!error) saved();
    else
      setError(
        error.code === "40001"
          ? "Someone changed this file. Copy your edits and refresh the catalog."
          : "Could not save. Check your access and try again.",
      );
  }
  async function check() {
    setBusy(true);
    const { error } = await browserAuth().rpc("finish_studio_asset", { p_id: item.id });
    setBusy(false);
    if (!error) saved();
    else setError("No complete file found. Resume with the original file.");
  }
  return (
    <Sheet
      open
      onClose={() => {
        if (!busy) leave(close);
      }}
      title={item.title}
      footer={
        editable ? (
          <VStack spacing="xs">
            {error ? (
              <Text role="alert" font="caption">
                {error}
              </Text>
            ) : null}
            {a.state === "review" && needs ? (
              <Text font="caption">Still needed for review: {needs}.</Text>
            ) : null}
            <HStack wrap className="justify-between">
              {choices("Status", "state", states)}
              <Button
                variant="primary"
                disabled={busy || !dirty || !a.title.trim() || (a.state === "review" && !!needs)}
                onClick={save}
              >
                {busy ? "Saving" : "Save"}
              </Button>
            </HStack>
          </VStack>
        ) : null
      }
    >
      <VStack spacing="md">
        <Text color="secondary" font="caption" className="break-words">
          {item.filename} · {item.bytes.toLocaleString("en-US")} bytes ·{" "}
          {item.mime ?? "Upload incomplete"} · {states[item.state]}
        </Text>
        {item.mime ? (
          <Preview item={item} />
        ) : editable && item.state === "draft" ? (
          <HStack wrap>
            <Button disabled={busy || dirty} onClick={check}>
              Check upload
            </Button>
            {resume ? (
              <>
                <Button disabled={busy || dirty} onClick={() => input.current?.click()}>
                  Resume upload
                </Button>
                <input
                  hidden
                  type="file"
                  ref={input}
                  accept={accept}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) resume(file);
                  }}
                />
              </>
            ) : null}
          </HStack>
        ) : null}
        {field("Title", "title")}
        <HStack wrap>
          {choices("Medium", "medium", media)}
          {choices("Type", "kind", {
            "": "Choose type",
            ...Object.fromEntries((kinds[a.medium] ?? []).map((k) => [k, k])),
          })}
        </HStack>
        {field("Description", "description", true)}
        <Text font="heading">Tags</Text>
        <Text color="secondary" font="caption">
          Separate tags with commas.
        </Text>
        {(Object.keys(tags) as (keyof typeof tags)[]).map((k) => {
          const prefix = lists[k].split(",").at(-1)?.trim().toLowerCase() ?? "";
          const suggestions = (known[k] ?? [])
            .filter(
              (t) =>
                t.toLowerCase().startsWith(prefix) &&
                !a[k].some((x) => x.toLowerCase() === t.toLowerCase()),
            )
            .slice(0, 5);
          return (
            <VStack key={k} spacing="xs">
              <VStack as="label" spacing="xs">
                <Text font="caption" color="secondary">
                  {tags[k]}
                </Text>
                <Input
                  disabled={disabled}
                  value={lists[k]}
                  onChange={(e) => changeTags(k, e.target.value)}
                />
              </VStack>
              {suggestions.length ? (
                <HStack wrap spacing="xs">
                  {suggestions.map((t) => (
                    <Chip
                      key={t}
                      size="small"
                      disabled={disabled}
                      onClick={() =>
                        changeTags(
                          k,
                          `${[...lists[k].split(",").slice(0, -1), t].map((v) => v.trim()).join(", ")}, `,
                        )
                      }
                    >
                      {t}
                    </Chip>
                  ))}
                </HStack>
              ) : null}
            </VStack>
          );
        })}
        <Text font="heading">Details</Text>
        <Checkbox
          disabled={disabled}
          checked={a.archival}
          onChange={(v) => set({ ...a, archival: v })}
        >
          From the archives
        </Checkbox>
        {Object.entries({ ...fields[a.medium], ...(a.archival ? archiveFields : {}) }).map(
          ([k, label]) => (
            <VStack as="label" spacing="xs" key={k}>
              <Text font="caption" color="secondary">
                {label}
              </Text>
              <Input
                disabled={disabled}
                value={typeof details[k] === "string" ? details[k] : ""}
                maxLength={300}
                onChange={(e) => set({ ...a, details: { ...details, [k]: e.target.value } })}
              />
            </VStack>
          ),
        )}
        <Text font="heading">Credits and rights</Text>
        {field("Credit line", "credit")}
        {field("Source", "source")}
        <HStack wrap>
          {choices("Origin", "origin", { "": "Choose origin", ...origins })}
          {choices("Rights", "rights", rights)}
        </HStack>
        {field("Terms and restrictions", "terms", true)}
        <Text font="caption" color="secondary">
          Keep private contact information and release documents out of these notes.
        </Text>
      </VStack>
    </Sheet>
  );
}
