"use client";

import {
  type Edition,
  editionKey,
  editionLabel,
  editionOf,
  TRANSLATIONS,
  type Translation,
} from "@ws/quran";
import {
  Button,
  Card,
  CloseGlyph,
  EyeGlyph,
  GlyphButton,
  GlyphLink,
  HStack,
  Text,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { tried } from "../../../../../../lib/dashboard/refusals";
import { bookHref } from "../../../../../../lib/reader/edition";
import { FlowPart, FlowRow, FlowRows, useFlow } from "../../../../_frame/flow";
import { SectionAdd } from "../../../../_frame/section-add";
import { publishEdition, removeEdition } from "../../actions";
import { Letters } from "../../letters";
import { type BuildStep, buildEdition, whyNot } from "./build";

export interface EditionLine {
  key: string;
  kept: { size_bytes: number; built_from: string } | null;
}

const megabytes = (bytes: number) =>
  `${(bytes / 1048576).toLocaleString("en-US", { maximumFractionDigits: 1 })} MB`;

/**
 * A language's PDF editions, each opened or downloaded, and built from the text as it stands: alone,
 * with the Arabic, or beside a second language. A build runs in this browser, one at a time, since
 * a book takes most of the memory a page may have; leaving the page stops it and changes nothing.
 */
export function Editions({
  language,
  editions,
  beside,
  mayBuild,
}: {
  language: Translation;
  editions: readonly EditionLine[];
  /** The languages one can be made with: those the viewer may write in. */
  beside: readonly Translation[];
  mayBuild: boolean;
}) {
  const { editable, say, run } = useFlow();
  const router = useRouter();
  const builds = mayBuild && editable;
  const [making, setMaking] = useState<{ key: string; step: BuildStep } | null>(null);
  const [adding, setAdding] = useState<"language" | Translation | null>(null);
  const [, settle] = useTransition();
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  // Half a book is lost if the page goes, so the browser asks first.
  useEffect(() => {
    if (!making) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [making]);

  const build = async (edition: Edition) => {
    const key = editionKey(edition);
    const label = editionLabel(edition);
    const kept = editions.find((e) => e.key === key)?.kept?.built_from ?? null;
    setAdding(null);
    try {
      const built = await buildEdition(edition, kept, (step) => {
        if (here.current) setMaking({ key, step });
      });
      if (!here.current) return;
      if (built === "unchanged") {
        say(`${label} is up to date`);
        setMaking(null);
        return;
      }
      const why = await tried(publishEdition(key, built));
      if (why) say(why, "danger");
      else {
        say(`${label} is published`);
        // Its row waits for the page to be read again, rather than say for a moment it is not built.
        settle(() => {
          router.refresh();
          setMaking(null);
        });
        return;
      }
    } catch (error) {
      if (here.current) say(whyNot(edition, error), "danger");
    }
    if (here.current) setMaking(null);
  };
  /** The two in the order their columns stand: the source first, then the language of this page. */
  const pair = (other: Translation, arabic: boolean): Edition =>
    other === "english"
      ? { language: other, beside: language, arabic }
      : { language, beside: other, arabic };

  // One being made for the first time has its row while it is made.
  const lines: readonly EditionLine[] =
    making && !editions.some((e) => e.key === making.key)
      ? [...editions, { key: making.key, kept: null }]
      : editions;

  return (
    <FlowPart
      title="Editions"
      add={
        builds && beside.length && !making ? (
          <SectionAdd
            label="Make an edition with a second language"
            aria-expanded={adding !== null}
            onClick={() => setAdding((a) => (a ? null : "language"))}
          />
        ) : null
      }
    >
      {adding ? (
        <Card className="enter rounded-sheet p-md">
          <VStack spacing="md">
            <Text as="h3" font="heading">
              {adding === "language"
                ? `Which language stands beside ${TRANSLATIONS[language].label}?`
                : `Should the Arabic stand with ${editionLabel(pair(adding, false))}?`}
            </Text>
            <HStack role="group" aria-label="New edition" spacing="xs" wrap>
              {adding === "language" ? (
                beside.map((l) => (
                  <Button key={l} onClick={() => setAdding(l)}>
                    {TRANSLATIONS[l].label}
                  </Button>
                ))
              ) : (
                <>
                  <Button onClick={() => void build(pair(adding, true))}>With the Arabic</Button>
                  <Button onClick={() => void build(pair(adding, false))}>
                    Without the Arabic
                  </Button>
                </>
              )}
            </HStack>
          </VStack>
        </Card>
      ) : null}
      <FlowRows>
        {lines.map(({ key, kept }) => {
          const edition = editionOf(key);
          if (!edition) return null;
          const label = editionLabel(edition);
          const file = kept ? bookHref(edition) : null;
          const busy = making?.key === key;
          return (
            <FlowRow
              key={key}
              picture={<Letters>PDF</Letters>}
              title={label}
              note={
                busy
                  ? making.step
                  : kept
                    ? `${megabytes(kept.size_bytes)}, edition ${kept.built_from.slice(0, 8)}`
                    : "Not built yet"
              }
              {...(file ? { href: file, file: "open" as const } : {})}
              actions={
                <HStack spacing="xs" alignment="center">
                  {busy ? (
                    <ThinkingStar label={making.step} />
                  ) : builds ? (
                    <Button
                      disabled={making !== null}
                      onClick={() => void build(edition)}
                      aria-label={`${kept ? "Rebuild" : "Build"} ${label}`}
                    >
                      {kept ? "Rebuild" : "Build"}
                    </Button>
                  ) : null}
                  {file ? (
                    <GlyphLink
                      as="a"
                      variant="glass"
                      href={file}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${label}`}
                    >
                      <EyeGlyph />
                    </GlyphLink>
                  ) : null}
                  {builds && kept && edition.beside && !busy ? (
                    <GlyphButton
                      variant="glass"
                      aria-label={`Remove ${label}`}
                      disabled={making !== null}
                      onClick={async () => {
                        if (await run(removeEdition(key), `${label} is removed`)) router.refresh();
                      }}
                    >
                      <CloseGlyph />
                    </GlyphButton>
                  ) : null}
                </HStack>
              }
            />
          );
        })}
      </FlowRows>
    </FlowPart>
  );
}
