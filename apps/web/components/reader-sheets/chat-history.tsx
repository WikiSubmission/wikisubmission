"use client";

import { PageSheetActions, PageSheetButton } from "@ws/reader";
import {
  Button,
  ChevronGlyph,
  CloseGlyph,
  cn,
  EditGlyph,
  EllipsisGlyph,
  EmptyState,
  FieldDialog,
  focusRing,
  GlyphButton,
  HStack,
  Input,
  List,
  Menu,
  Option,
  OptionList,
  Text,
  TextButton,
  VStack,
} from "@ws/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  HISTORY_PAGE,
  listSavedChats,
  removeSavedChats,
  removeSavedChatsSince,
  renameSavedChat,
  type SavedChat,
} from "../../lib/ai/chat-saved";
import { openSavedChat } from "../../lib/ai/chat-session";
import { timeOfDay } from "../../lib/format";
import { byWhen } from "../../lib/history";
import { ShareChatDialog } from "./share-chat";

/** A stretch of the chats to remove, back from now, as the app's History offers them. */
type Stretch = "day" | "week" | "month" | "all";

const STRETCHES: ReadonlyArray<readonly [Stretch, string]> = [
  ["day", "Delete the last day"],
  ["week", "Delete the last week"],
  ["month", "Delete the last month"],
  ["all", "Delete all chats"],
];

/** Where a stretch begins, or null for every chat. */
function since(stretch: Stretch, now = new Date()): Date | null {
  const d = new Date(now);
  if (stretch === "day") d.setDate(d.getDate() - 1);
  else if (stretch === "week") d.setDate(d.getDate() - 7);
  else if (stretch === "month") d.setMonth(d.getMonth() - 1);
  else return null;
  return d;
}

/** When a chat was last carried on: the time today, else the day. */
const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? timeOfDay(d)
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

/**
 * The account's saved chats, the latest first, a page at a time, gathered under when they were
 * last carried on (Today, Yesterday, Previous 7 Days, Previous 30 Days, then each month), each
 * period folding under its heading's accent chevron, as the app's: a press opens one in the chat,
 * the pencil beside it renames it, and the x removes it once the reader confirms. A shared chat
 * says Shared beside its time, which opens its Share card. The bar's More removes a stretch of
 * them (the last day, week or month) or all, asked first. Downloading them all is in the account's
 * settings.
 */
export function ChatHistory({ onOpened }: { onOpened: () => void }) {
  const [chats, setChats] = useState<SavedChat[] | null>(null);
  const [more, setMore] = useState(false);
  const [why, setWhy] = useState("");
  // The chat being renamed (with the words so far) or removed, each in its own centered card.
  const [renaming, setRenaming] = useState<{ chat: SavedChat; title: string } | null>(null);
  const [removing, setRemoving] = useState<SavedChat | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  /** The periods folded away by their headings' chevrons. */
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const fold = (title: string) =>
    setFolded((was) => {
      const next = new Set(was);
      if (!next.delete(title)) next.add(title);
      return next;
    });
  const [menu, setMenu] = useState(false);
  const moreControl = useRef<HTMLSpanElement>(null);
  const [clearing, setClearing] = useState<Stretch | null>(null);
  // The whole title selected once the card has opened and focused it, so typing replaces it.
  const titleField = useRef<HTMLInputElement>(null);
  const renamingId = renaming?.chat.id;
  useEffect(() => {
    if (!renamingId) return;
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => titleField.current?.select()),
    );
    return () => cancelAnimationFrame(frame);
  }, [renamingId]);
  // Read from the number already listed, so a chat removed meanwhile skips none after it; a chat
  // carried on meanwhile, read twice, is listed once.
  const load = useCallback(async (from: number) => {
    try {
      const next = await listSavedChats(from);
      setChats((had) => {
        if (from === 0) return next;
        const listed = new Set((had ?? []).map((c) => c.id));
        return [...(had ?? []), ...next.filter((c) => !listed.has(c.id))];
      });
      setMore(next.length === HISTORY_PAGE);
      setWhy("");
    } catch {
      setWhy("Your chats could not be read. Try again.");
      setChats((had) => had ?? []);
    }
  }, []);
  useEffect(() => {
    void load(0);
  }, [load]);

  const open = async (id: string) => {
    try {
      await openSavedChat(id);
      onOpened();
    } catch {
      setWhy("That chat could not be opened.");
    }
  };
  const remove = async (id: string) => {
    setBusy(true);
    try {
      await removeSavedChats(id);
      setChats((had) => (had ?? []).filter((c) => c.id !== id));
      setRemoving(null);
      setFailed(null);
    } catch {
      setFailed("That chat was not removed. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const rename = async (id: string, title: string) => {
    setBusy(true);
    try {
      await renameSavedChat(id, title);
      const next = title.trim().replace(/\s+/g, " ");
      setChats((had) => (had ?? []).map((c) => (c.id === id ? { ...c, title: next } : c)));
      setRenaming(null);
      setFailed(null);
    } catch {
      setFailed("The title was not saved. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const clear = async (stretch: Stretch) => {
    setBusy(true);
    try {
      const from = since(stretch);
      await (from ? removeSavedChatsSince(from) : removeSavedChats());
      setClearing(null);
      setFailed(null);
    } catch {
      setFailed("Not every chat was deleted. Try again.");
    } finally {
      setBusy(false);
      // Read again either way, so what did go is gone from the list.
      void load(0);
    }
  };

  if (chats === null) return null;
  return (
    <VStack spacing="md">
      {chats.length ? (
        <PageSheetActions>
          <span ref={moreControl} className="inline-flex">
            <PageSheetButton
              aria-label="More"
              title="More"
              aria-haspopup="dialog"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
            >
              <EllipsisGlyph />
            </PageSheetButton>
          </span>
        </PageSheetActions>
      ) : null}
      <Menu
        anchor={moreControl}
        open={menu}
        onClose={() => setMenu(false)}
        trailing
        aria-label="Delete chats"
      >
        <OptionList>
          {STRETCHES.map(([stretch, label]) => (
            <Option
              key={stretch}
              title={label}
              destructive
              onClick={() => {
                setMenu(false);
                setFailed(null);
                setClearing(stretch);
              }}
            />
          ))}
        </OptionList>
      </Menu>
      {why ? (
        <Text font="caption" color="danger" aria-live="polite">
          {why}
        </Text>
      ) : null}
      {chats.length ? (
        byWhen(chats, (c) => c.updated).map((group) => {
          const shown = !folded.has(group.title);
          return (
            <VStack key={group.title} spacing="sm">
              {/* The period's name with the accent chevron at its end, folding its rows away. */}
              <Text as="h2" font="label">
                <button
                  type="button"
                  aria-expanded={shown}
                  onClick={() => fold(group.title)}
                  className={cn(
                    "flex w-full items-center justify-between gap-sm text-start",
                    focusRing,
                  )}
                >
                  {group.title}
                  <ChevronGlyph
                    direction="down"
                    color="tertiary"
                    className={cn("transition-transform duration-settle", !shown && "-rotate-90")}
                  />
                </button>
              </Text>
              {shown ? (
                <List as="ul" aria-label={group.title}>
                  {group.items.map((c) => (
                    <li key={c.id}>
                      <HStack spacing="xs" className="min-h-hit pe-xs hover-wash">
                        <div className="flex min-w-0 flex-1 flex-col items-start py-xs ps-sm">
                          <button
                            type="button"
                            onClick={() => void open(c.id)}
                            className={cn("w-full min-w-0 rounded-control text-left", focusRing)}
                          >
                            <Text as="span" font="label" className="block w-full truncate">
                              {c.title}
                            </Text>
                          </button>
                          <Text as="span" font="caption" color="tertiary">
                            {when(c.updated)}
                            {/* A shared chat says so beside its time; a press opens its Share card. */}
                            {c.shared ? (
                              <>
                                {" · "}
                                <TextButton font="caption" onClick={() => setSharing(c.id)}>
                                  Shared
                                </TextButton>
                              </>
                            ) : null}
                          </Text>
                        </div>
                        <GlyphButton
                          aria-label={`Rename ${c.title}`}
                          title="Rename"
                          onClick={() => {
                            setFailed(null);
                            setRenaming({ chat: c, title: c.title });
                          }}
                        >
                          <EditGlyph />
                        </GlyphButton>
                        <GlyphButton
                          aria-label={`Remove ${c.title}`}
                          title="Remove"
                          onClick={() => {
                            setFailed(null);
                            setRemoving(c);
                          }}
                        >
                          <CloseGlyph />
                        </GlyphButton>
                      </HStack>
                    </li>
                  ))}
                </List>
              ) : null}
            </VStack>
          );
        })
      ) : (
        <EmptyState>Your chats are kept here as you have them.</EmptyState>
      )}
      <FieldDialog
        open={renaming !== null}
        onClose={() => setRenaming(null)}
        title="Rename chat"
        canSave={Boolean(renaming?.title.trim()) && renaming?.title.trim() !== renaming?.chat.title}
        busy={busy}
        error={failed}
        onSave={() => {
          if (renaming) void rename(renaming.chat.id, renaming.title);
        }}
      >
        <Input
          aria-label="Title"
          data-autofocus
          ref={titleField}
          maxLength={120}
          value={renaming?.title ?? ""}
          disabled={busy}
          onChange={(e) => renaming && setRenaming({ ...renaming, title: e.target.value })}
        />
      </FieldDialog>
      <FieldDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Remove this chat?"
        note={`"${removing?.title ?? ""}" is removed from your account now. This cannot be undone.`}
        destructive
        busy={busy}
        error={failed}
        saveLabel="Remove"
        onSave={() => {
          if (removing) void remove(removing.id);
        }}
      />
      <FieldDialog
        open={clearing !== null}
        onClose={() => setClearing(null)}
        title={STRETCHES.find(([id]) => id === clearing)?.[1] ?? ""}
        note="The chats go from your account on every device. This cannot be undone."
        destructive
        busy={busy}
        error={clearing ? failed : null}
        saveLabel="Delete"
        onSave={() => {
          if (clearing) void clear(clearing);
        }}
      />
      {sharing ? (
        <ShareChatDialog
          id={sharing}
          open
          onClose={() => setSharing(null)}
          onChange={(link) =>
            setChats((had) =>
              (had ?? []).map((c) => (c.id === sharing ? { ...c, shared: link !== null } : c)),
            )
          }
        />
      ) : null}
      {more ? (
        <div>
          <Button onClick={() => void load(chats.length)}>Show more</Button>
        </div>
      ) : null}
    </VStack>
  );
}
