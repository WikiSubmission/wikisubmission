"use client";

import { ArrowOutGlyph, Button, Card, cn, HStack, ShareGlyph, Sheet, Text, VStack } from "@ws/ui";
import { useEffect, useState, useTransition } from "react";
import { useChat } from "../../lib/ai/chat-hooks";
import { shareChat, sharedLinkOf, shareGuestChat, unshareChat } from "../../lib/ai/chat-saved";

/** Who can read a shared chat, said once for both kinds. */
const ANYONE = "Anyone with the link can read this chat as it is now.";

/**
 * The share card, drawn as the sign-in card is: the share glyph in a round fill (the accent's wash
 * once there is a link), what stands (Not shared, or Shared with the link's address beneath), and
 * the one action that leads at the trailing end, Create link and then Copy link. Beneath, quiet,
 * Open link and, where the link can be taken back, Stop sharing; then the line on who can read it.
 */
function ShareCard({
  link,
  pending,
  copied,
  note,
  create,
  copy,
  stop,
}: {
  link: string | null;
  pending: boolean;
  copied: boolean;
  /** What the link holds, beneath the card. */
  note: string;
  create: () => void;
  copy: () => void;
  /** Takes the link away; left out where it cannot be (a guest's copy). */
  stop?: () => void;
}) {
  return (
    <VStack spacing="md">
      <Card>
        <HStack spacing="md">
          <Text
            as="span"
            color={link ? "accent" : "secondary"}
            aria-hidden
            className={cn(
              "flex size-hit shrink-0 items-center justify-center rounded-pill",
              link ? "bg-accent-wash" : "bg-fill",
            )}
          >
            <ShareGlyph />
          </Text>
          <VStack spacing="xs" className="min-w-0 flex-1">
            <Text font="label" color="primary">
              {link ? "Shared" : "Not shared"}
            </Text>
            <Text font="caption" className="truncate">
              {link ? link.replace(/^https?:\/\//, "") : "Make a link to share it."}
            </Text>
          </VStack>
          <Button variant="primary" size="small" disabled={pending} onClick={link ? copy : create}>
            {link ? (copied ? "Copied" : "Copy link") : "Create link"}
          </Button>
        </HStack>
      </Card>
      {link ? (
        <HStack spacing="xs" wrap>
          <Button
            size="small"
            variant="glass"
            disabled={pending}
            onClick={() => window.open(link, "_blank", "noopener")}
          >
            <ArrowOutGlyph aria-hidden />
            Open link
          </Button>
          {stop ? (
            <Button size="small" variant="glass" destructive disabled={pending} onClick={stop}>
              Stop sharing
            </Button>
          ) : null}
        </HStack>
      ) : null}
      <Text font="caption">{`${ANYONE} ${note}`}</Text>
    </VStack>
  );
}

/** Why the last act failed, on the danger wash, as the dialogs say it. */
function Failure({ why }: { why: string | null }) {
  return (
    <Text
      role="status"
      font="subhead"
      color="danger"
      className={cn("rounded-control bg-danger-wash px-sm py-xs", !why && "sr-only")}
    >
      {why}
    </Text>
  );
}

/**
 * The card that shares a saved chat: a link to the chat as it stands now, for anyone who has it,
 * as the AI providers share a conversation. Nothing is shared until the reader asks; copying
 * again carries the same link on to the newer messages, and Stop sharing takes it away. Opened
 * from the chat's toolbar, from the pill under its last answer, or from History.
 */
export function ShareChatDialog({
  id,
  open,
  onClose,
  onChange,
}: {
  id: string;
  open: boolean;
  onClose: () => void;
  /** The link as it now stands, or null once sharing stops, for History to mark the row. */
  onChange?: (link: string | null) => void;
}) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!open) return;
    setCopied(false);
    setWhy(null);
    start(async () => {
      setLink(await sharedLinkOf(id).catch(() => null));
    });
  }, [open, id]);
  const act = (work: () => Promise<void>, failed: string) =>
    start(async () => {
      try {
        await work();
        setWhy(null);
      } catch {
        setWhy(failed);
      }
    });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Share this chat"
      anchor="center"
      dismiss="none"
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <VStack spacing="sm">
        <ShareCard
          link={link}
          pending={pending}
          copied={copied}
          note="Answers drawn from material only the team can read are left out."
          create={() =>
            act(async () => {
              const made = await shareChat(id);
              setLink(made);
              onChange?.(made);
            }, "The link was not made. Try again.")
          }
          copy={() =>
            act(async () => {
              // Copied as it stands now: the link carries on to the newer messages.
              const made = await shareChat(id);
              await navigator.clipboard.writeText(made);
              setCopied(true);
            }, "The link was not copied. Try again.")
          }
          stop={() =>
            act(async () => {
              await unshareChat(id);
              setLink(null);
              setCopied(false);
              onChange?.(null);
            }, "Sharing was not stopped. Try again.")
          }
        />
        <Failure why={why} />
      </VStack>
    </Sheet>
  );
}

/** Share, a small pill under a saved chat's last answer, as the app's: it opens the card. */
export function ShareChat({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SharePill onClick={() => setOpen(true)} />
      <ShareChatDialog id={id} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Share, as the answer's other pills are drawn. */
function SharePill({ onClick }: { onClick: () => void }) {
  return (
    <Button size="small" variant="glass" aria-label="Share this chat" onClick={onClick}>
      <ShareGlyph aria-hidden />
      Share
    </Button>
  );
}

/**
 * The share for a chat begun without an account: the service keeps a copy under a link once it
 * has checked that every answer is its own. The link stands as the chat stood; a share after more
 * was said makes a new one, and there is no taking a link away, since the copy has no owner.
 */
export function ShareGuestChat() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SharePill onClick={() => setOpen(true)} />
      <ShareGuestChatDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The guest's share card, from the pill under the last answer or the chat's More. */
export function ShareGuestChatDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { chat } = useChat();
  const link = chat.shared ?? null;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Share this chat"
      anchor="center"
      dismiss="none"
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <VStack spacing="sm">
        <ShareCard
          link={link}
          pending={pending}
          copied={copied}
          note="The link stays as it is; sharing again after more is said makes a new one."
          create={() =>
            start(async () => {
              try {
                await shareGuestChat();
                setWhy(null);
              } catch (e) {
                setWhy(e instanceof Error ? e.message : "The link was not made. Try again.");
              }
            })
          }
          copy={() =>
            start(async () => {
              if (!link) return;
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                setWhy(null);
              } catch {
                setWhy("The link was not copied. Try again.");
              }
            })
          }
        />
        <Failure why={why} />
      </VStack>
    </Sheet>
  );
}
