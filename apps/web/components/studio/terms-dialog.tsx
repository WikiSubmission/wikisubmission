"use client";

import { site } from "@ws/site";
import { Button, CopyGlyph, Sheet, Text, TextButton, TextLink, useToast, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";

/** What each kind of stated terms asks of whoever uses the work. */
const GUIDANCE = [
  [
    "Free to use with credit",
    "Use it and change it in your own projects, and give the credit beside your work.",
  ],
  ["Free to use", "Use it and change it. No credit is asked, though it is welcome."],
  [
    "Ask before using",
    "Get permission from whoever is credited before you publish, share or change it.",
  ],
  [
    "Other terms",
    "Follow them as written. Where they do not cover what you have in mind, ask first.",
  ],
] as const;

/**
 * A work's stated terms, and how to act on terms of any kind, in a small card in the middle of the
 * screen. `trigger` draws what opens it: a fact's words, or a mark.
 */
export function TermsDialog({
  terms,
  credit,
  trigger,
}: {
  terms: string;
  /** The line to give beside a work that uses this one. */
  credit: string;
  trigger?: (open: () => void) => ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const { toast, show } = useToast();
  const open = () => setShown(true);
  return (
    <>
      {trigger ? trigger(open) : <TextButton onClick={open}>{terms}</TextButton>}
      <Sheet open={shown} onClose={() => setShown(false)} title="Using this" anchor="center">
        <VStack spacing="md" alignment="leading">
          {GUIDANCE.map(([name, says]) => (
            <VStack key={name} spacing="xs" alignment="leading">
              <Text font="label">{name}</Text>
              <Text color="secondary">{says}</Text>
            </VStack>
          ))}
          <Text font="caption" color="secondary">
            Questions go to <TextLink href={`mailto:${site.contact}`}>{site.contact}</TextLink>.
          </Text>
          <Button
            variant="glass"
            onClick={() =>
              void navigator.clipboard.writeText(credit).then(
                () => show("Credit copied"),
                () => show("The credit could not be copied", "danger"),
              )
            }
          >
            <CopyGlyph aria-hidden />
            Copy the credit
          </Button>
        </VStack>
      </Sheet>
      {toast}
    </>
  );
}
