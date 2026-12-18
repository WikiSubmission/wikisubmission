"use client";

import { Button, Chip, ChipGroup, FieldDialog, HStack, Input, TextArea, VStack } from "@ws/ui";
import { useState } from "react";
import {
  BOOKMARK_EDIT_TITLE,
  BOOKMARK_NOTE,
  BOOKMARK_TAG_ADD,
  BOOKMARK_TAG_NEW,
  BOOKMARK_TAGS,
} from "../../content/bookmarks";
import { NOT_SAVED } from "../../content/errors";
import {
  BOOKMARK_NOTE_LIMIT,
  BOOKMARK_TAG_LENGTH,
  BOOKMARK_TAG_LIMIT,
  type Bookmark,
  tidyTags,
} from "../../lib/bookmarks";
import { useBookmarks } from "./bookmarks";

/**
 * A bookmark's note and tags in one dialog: the note, then every tag in use as a chip to file it
 * under or take it from, and a field for a new one, which Enter or Add files it under (and Save,
 * if it is still being typed). Save writes both; one that fails says so and keeps what was
 * typed. Mounted while open, so it starts from the bookmark as it is.
 */
export function BookmarkEditor({
  bookmark,
  known,
  onClose,
}: {
  bookmark: Bookmark;
  /** Every tag in use across the bookmarks, A to Z. */
  known: readonly string[];
  onClose: () => void;
}) {
  const bookmarks = useBookmarks();
  const [note, setNote] = useState(bookmark.note);
  const [tags, setTags] = useState<string[]>(bookmark.tags);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const shown = [...known, ...tags.filter((t) => !known.includes(t))];
  const full = tags.length >= BOOKMARK_TAG_LIMIT;
  // The tags with the one still being typed, which Save files it under too. A tag in use by
  // another spelling is filed under as it is already spelled.
  const [typedTag] = full ? [] : tidyTags([typed]);
  const filed = typedTag
    ? tidyTags([...tags, shown.find((t) => t.toLowerCase() === typedTag.toLowerCase()) ?? typedTag])
    : tags;
  const changed =
    note.trim() !== bookmark.note || JSON.stringify(filed) !== JSON.stringify(bookmark.tags);

  const toggle = (tag: string) =>
    setTags((now) => (now.includes(tag) ? now.filter((t) => t !== tag) : tidyTags([...now, tag])));
  const add = () => {
    setTags(filed);
    setTyped("");
  };
  const save = async () => {
    if (!bookmarks) return;
    setBusy(true);
    setFailed(false);
    const done = await bookmarks.edit(bookmark, { note, tags: filed });
    setBusy(false);
    if (done) onClose();
    else setFailed(true);
  };

  return (
    <FieldDialog
      open
      onClose={onClose}
      title={BOOKMARK_EDIT_TITLE}
      onSave={() => void save()}
      canSave={changed}
      busy={busy}
      error={failed ? NOT_SAVED : undefined}
    >
      <VStack spacing="md">
        <TextArea
          data-autofocus
          aria-label={BOOKMARK_NOTE}
          placeholder={BOOKMARK_NOTE}
          rows={3}
          maxLength={BOOKMARK_NOTE_LIMIT}
          value={note}
          disabled={busy}
          onChange={(e) => setNote(e.target.value)}
        />
        {shown.length ? (
          <ChipGroup label={BOOKMARK_TAGS}>
            {shown.map((tag) => (
              <Chip
                key={tag}
                selected={tags.includes(tag)}
                disabled={busy || (full && !tags.includes(tag))}
                onClick={() => toggle(tag)}
              >
                {tag}
              </Chip>
            ))}
          </ChipGroup>
        ) : null}
        <HStack spacing="xs">
          <Input
            aria-label={BOOKMARK_TAG_NEW}
            placeholder={BOOKMARK_TAG_NEW}
            maxLength={BOOKMARK_TAG_LENGTH}
            value={typed}
            disabled={busy || full}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              // Enter files the tag rather than saving the dialog.
              if (e.key !== "Enter" || !typed.trim()) return;
              e.preventDefault();
              add();
            }}
            className="flex-1"
          />
          {/* As tall as the field it stands beside. */}
          <Button size="large" disabled={busy || full || !typed.trim()} onClick={add}>
            {BOOKMARK_TAG_ADD}
          </Button>
        </HStack>
      </VStack>
    </FieldDialog>
  );
}
