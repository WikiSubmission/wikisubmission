"use client";

import {
  Button,
  ButtonLink,
  ChevronGlyph,
  Grid,
  HStack,
  Input,
  Text,
  TextArea,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Failure } from "../../../../../../../components/failure";
import type { QuranKey, QuranTable } from "../../../../../../../lib/dashboard/quran-data";
import { tried } from "../../../../../../../lib/dashboard/refusals";
import { useEditAccess } from "../../../../../_frame/edit-access";
import { Flow, FlowBody, FlowName, FlowWords } from "../../../../../_frame/flow";
import { saveQuranText } from "../../../../../_frame/quran-actions";
import { useUnsaved } from "../../../../../_frame/unsaved";

interface WorkField {
  table: QuranTable;
  key: QuranKey;
  column: string;
  /** What it is: Verse, Subtitle, Footnote, Sura title. */
  label: string;
  /** The English it is translated from. */
  source: string;
  /** The language's words as stored. */
  value: string;
  multiline: boolean;
}

type Step = { id: string; href: string } | null;

/**
 * A verse to write in one language: the Arabic over it all, then each of its parts (at a sura's
 * start its title, a subtitle where English has one, the verse, a footnote where English has
 * one), the English and the language's field side by side on a desk, so what is written is read
 * against what it is written from, and one under the other on a phone. The verse's own field
 * takes the keyboard as each verse arrives, so a run of verses is typed without reaching for the
 * pointer. One button at its foot saves what changed and goes on to the next verse, or
 * goes on when nothing did; Command or Control with Return does the same from a field, which the
 * button names to assistive technology. A refusal keeps the page and says which part and why. The
 * verse before is a step back beside it. Someone who may only read has the
 * fields closed and the next verse as a plain step on, never a dead end. Leaving with
 * words unsaved asks first.
 */
export function VerseWork({
  id,
  sura,
  arabic,
  language,
  fields,
  previous,
  next,
  done,
}: {
  id: string;
  /** The sura it is in, by its English title. */
  sura: string;
  arabic: string;
  language: { label: string; dir: "ltr" | "rtl"; lang: string };
  fields: WorkField[];
  previous: Step;
  next: Step;
  /** Where the last verse goes on to: the language's page. */
  done: string;
}) {
  const router = useRouter();
  const [drafts, setDrafts] = useState(() => fields.map((f) => f.value));
  // The stored words each draft was written over. When the page reads a field anew after a
  // "changed since" refusal, its draft becomes the newer words, so the next Save is made over what
  // the other translator wrote, in sight, rather than sending the old draft over it unseen.
  const [over, setOver] = useState(() => fields.map((f) => f.value));
  if (fields.some((f, i) => f.value !== over[i])) {
    setDrafts((all) =>
      all.map((d, i) => (fields[i]?.value !== over[i] ? (fields[i]?.value ?? d) : d)),
    );
    setOver(fields.map((f) => f.value));
  }
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const edits = useEditAccess();
  const above = useMemo(() => [{ label: language.label, href: done }], [language.label, done]);
  // The verse's own words are what is written most: its field takes the keyboard as it arrives.
  const first = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (edits) first.current?.focus({ preventScroll: true });
  }, [edits]);
  const changed = fields.filter((f, i) => (drafts[i] ?? "").trim() !== f.value);
  useUnsaved(changed.length > 0);
  const onward = next?.href ?? done;
  const label = changed.length
    ? next
      ? `Save, then ${next.id}`
      : "Save"
    : next
      ? `On to ${next.id}`
      : `Back to ${language.label}`;

  const go = () =>
    start(async () => {
      setWhy(null);
      for (const [i, f] of fields.entries()) {
        const draft = (drafts[i] ?? "").trim();
        if (draft === f.value) continue;
        const failed = await tried(saveQuranText(f.table, f.key, f.column, f.value, draft));
        if (failed) {
          // The page reads the newer words into the field itself, so it says what to do with them.
          const said = failed.startsWith("Changed since")
            ? "Someone saved newer words. They are in the field now: check them and save again."
            : failed;
          setWhy(`${f.label}: ${said}`);
          router.refresh();
          return;
        }
      }
      router.push(onward);
    });

  return (
    <Flow>
      <FlowBody>
        <VStack spacing="md">
          <FlowName label="Verse" value={id} above={above} />
          <FlowWords parts={[`From ${sura}, to write in ${language.label}.`]} />
        </VStack>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending && edits) go();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !pending && edits) {
              e.preventDefault();
              go();
            }
          }}
        >
          <VStack spacing="lg">
            <Text font="arabic" dir="rtl" lang="ar">
              {arabic}
            </Text>
            {fields.map((f, i) => (
              <VStack key={`${f.table} ${f.column}`} spacing="sm">
                <Text as="h2" font="heading">
                  {f.label}
                </Text>
                <Grid cols={2} base={1} spacing="md" alignment="top">
                  <Text font="subhead" color="secondary" className="whitespace-pre-line">
                    {f.source || "English has none."}
                  </Text>
                  {f.multiline ? (
                    <TextArea
                      aria-label={`${f.label} in ${language.label}`}
                      dir={language.dir}
                      lang={language.lang}
                      value={drafts[i] ?? ""}
                      disabled={pending}
                      readOnly={!edits}
                      {...(f.table === "quran_verses" ? { ref: first } : {})}
                      onChange={(e) =>
                        setDrafts((all) => all.map((d, j) => (j === i ? e.target.value : d)))
                      }
                    />
                  ) : (
                    <Input
                      aria-label={`${f.label} in ${language.label}`}
                      dir={language.dir}
                      lang={language.lang}
                      value={drafts[i] ?? ""}
                      disabled={pending}
                      readOnly={!edits}
                      onChange={(e) =>
                        setDrafts((all) => all.map((d, j) => (j === i ? e.target.value : d)))
                      }
                    />
                  )}
                </Grid>
              </VStack>
            ))}
            <Failure why={why} />
            <HStack spacing="sm" wrap>
              {previous ? (
                <ButtonLink href={previous.href} aria-label={`Back to ${previous.id}`}>
                  <ChevronGlyph direction="back" aria-hidden />
                  {previous.id}
                </ButtonLink>
              ) : null}
              {edits ? (
                <Button
                  type="submit"
                  variant="primary"
                  disabled={pending}
                  aria-keyshortcuts="Meta+Enter Control+Enter"
                >
                  {label}
                </Button>
              ) : next ? (
                <ButtonLink href={next.href} variant="primary">
                  On to {next.id}
                </ButtonLink>
              ) : null}
            </HStack>
          </VStack>
        </form>
      </FlowBody>
    </Flow>
  );
}
