"use client";

import type { AiAllowance } from "@ws/db/contract";
import { PageSheetButton } from "@ws/reader";
import { BoltGlyph, Button, DeeperGlyph, Menu, Option, OptionList, Text } from "@ws/ui";
import { useRef, useState } from "react";
import { ANSWER_MODE } from "../../content/assistant";
import { useFast } from "../../lib/ai/chat-fast";

/**
 * How deep the next answer goes, as the app chooses it: a press opens Fast and Deeper, each with
 * its glyph and a line on what it does, the one chosen checked, and beneath them how many deeper
 * answers the day has left. As a `pill` it stands under "Ask anything." before anything is said,
 * naming the mode; as a `glyph` it stands in the chat's toolbar. For an account only: a guest's
 * answers are always fast.
 */
export function AnswerMode({
  face,
  allowance,
}: {
  face: "pill" | "glyph";
  allowance: AiAllowance | null;
}) {
  const [fast, setFast] = useFast();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const Glyph = fast ? BoltGlyph : DeeperGlyph;
  const name = fast ? ANSWER_MODE.fast : ANSWER_MODE.deeper;
  const left =
    allowance && allowance.deeper > 0 ? Math.max(0, allowance.deeper - allowance.deeperUsed) : null;
  const trigger = {
    onClick: () => setOpen((o) => !o),
    "aria-label": `${ANSWER_MODE.label}: ${name}`,
    "aria-haspopup": "dialog" as const,
    "aria-expanded": open,
  };
  const choose = (on: boolean) => {
    setOpen(false);
    setFast(on);
  };
  return (
    <>
      <span ref={anchor} className="inline-flex">
        {face === "pill" ? (
          <Button size="small" {...trigger}>
            <Glyph color="accent" aria-hidden />
            {name}
          </Button>
        ) : (
          <PageSheetButton title={`${ANSWER_MODE.label}: ${name}`} {...trigger}>
            <Glyph {...(fast ? {} : { color: "accent" as const })} />
          </PageSheetButton>
        )}
      </span>
      <Menu
        anchor={anchor}
        open={open}
        onClose={() => setOpen(false)}
        side="below"
        {...(face === "glyph" ? { trailing: true } : {})}
        aria-label={ANSWER_MODE.label}
      >
        <OptionList>
          <Option
            title={ANSWER_MODE.fast}
            subtitle={ANSWER_MODE.fastNote}
            leading={<BoltGlyph />}
            selected={fast}
            onClick={() => choose(true)}
          />
          <Option
            title={ANSWER_MODE.deeper}
            subtitle={ANSWER_MODE.deeperNote}
            leading={<DeeperGlyph />}
            selected={!fast}
            onClick={() => choose(false)}
          />
        </OptionList>
        {left !== null ? (
          <Text font="caption" className="px-md pt-xs pb-sm">
            {ANSWER_MODE.left(left)}
          </Text>
        ) : null}
      </Menu>
    </>
  );
}
