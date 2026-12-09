"use client";

import {
  Button,
  Card,
  ChevronGlyph,
  cn,
  focusRing,
  HStack,
  ListGlyph,
  Option,
  OptionGroup,
  OptionList,
  PlayGlyph,
  Sheet,
  SheetButton,
  Spacer,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { Fragment, useEffect, useRef, useState } from "react";
import {
  type Clip,
  type GuideStep,
  PRAYER_GUIDE,
  PRAYER_RECORDING,
} from "../../content/prayer-guide";
import { useAddressSearch } from "../../lib/reader/overlay";
import { quranQuery } from "../../lib/reader/params";
import { STEP_PICTURE } from "./prayer-pictograms";

/** The address's fragment that opens the guide, so a link can share it. */
const HASH = "#how-to-pray";

/** "1:05", a clip's length as the player says one. */
const length = (clip: Clip) => {
  const s = Math.max(0, clip.to - clip.from);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** A verse's address in the Quran, which the site's verse sheet opens over the page. */
const verseHref = (chapter: string | number, verse: string | number) =>
  `/quran/${chapter}?verse=${verse}`;

/**
 * A paragraph with each "[2:144]" in it a link to the verse. The site raises a cited verse in its
 * own verse sheet rather than leaving the page (`SiteVerseSheets`), as it does for any citation.
 */
function Prose({ children }: { children: string }) {
  // Each part keyed by where it starts in the paragraph, which no other part shares.
  let at = 0;
  const parts = children.split(/(\[\d+:\d+\])/).map((text) => {
    const part = { text, at };
    at += text.length;
    return part;
  });
  return (
    <Text>
      {parts.map(({ text, at }) => {
        const verse = text.match(/^\[(\d+):(\d+)\]$/);
        return verse ? (
          <TextLink key={at} href={verseHref(verse[1] ?? "", verse[2] ?? "")}>
            {text}
          </TextLink>
        ) : (
          <Fragment key={at}>{text}</Fragment>
        );
      })}
    </Text>
  );
}

/**
 * A stretch of the recording, played where it stands: the browser's own player, opened only once
 * it is asked for, so the page loads none of the recording until then. The address names the
 * stretch (`#t=from,to`), so it starts there and stops at its end.
 */
function ClipPlayer({ clip, label }: { clip: Clip; label: string }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <HStack>
        <Button size="small" onClick={() => setOpen(true)} aria-label={`Watch: ${label}`}>
          <PlayGlyph aria-hidden />
          {PRAYER_GUIDE.watch} · {length(clip)}
        </Button>
      </HStack>
    );
  return (
    <VStack spacing="xs">
      {/* biome-ignore lint/a11y/useMediaCaption: the recording's captions are its transcript, served with the full player in the Library. */}
      <video
        className="aspect-video w-full rounded-card"
        src={`${PRAYER_RECORDING.file}#t=${clip.from},${clip.to}`}
        controls
        autoPlay
        playsInline
        preload="metadata"
        aria-label={label}
      />
      <HStack>
        <Button size="small" onClick={() => setOpen(false)}>
          {PRAYER_GUIDE.hide}
        </Button>
      </HStack>
    </VStack>
  );
}

/** One page of the stepper: the step's words, what is said in it, and its clip. */
function StepBody({ step }: { step: GuideStep }) {
  return (
    <VStack spacing="md">
      {step.body.map((p) => (
        <Prose key={p}>{p}</Prose>
      ))}
      {step.list ? (
        <ol className="list-decimal ps-lg">
          {step.list.map((item) => (
            <li key={item}>
              <Text>{item}</Text>
            </li>
          ))}
        </ol>
      ) : null}
      {step.say ? (
        <VStack>
          {step.say.map((s, i) => (
            <VStack
              as="figure"
              key={s.words}
              spacing="xs"
              className={i === 0 ? "pb-md" : "border-hairline-1 border-t py-md"}
            >
              <Text font="label" color={s.verse ? "secondary" : "primary"} lang="ar-Latn">
                {s.words}
              </Text>
              {s.verse ? (
                <>
                  <Text as="blockquote" font="quote">
                    {s.meaning}
                  </Text>
                  <Text as="figcaption" font="subhead" color="tertiary">
                    <TextLink href={verseHref(...(s.verse.split(":") as [string, string]))}>
                      Quran {s.verse}
                    </TextLink>
                  </Text>
                </>
              ) : (
                <Text color="secondary">{s.meaning}</Text>
              )}
            </VStack>
          ))}
        </VStack>
      ) : null}
      {step.clip ? <ClipPlayer clip={step.clip} label={step.title} /> : null}
    </VStack>
  );
}

/** How many units each prayer has, a page of its own near the end. */
function Units() {
  const u = PRAYER_GUIDE.units;
  return (
    <VStack spacing="md">
      {u.rows.map((r) => (
        <VStack key={r.prayer} spacing="xs">
          <HStack>
            <Text font="label" color="primary">
              {r.prayer}
            </Text>
            <Spacer />
            <Text font="label" className="tabular-nums">
              {r.units} units
            </Text>
          </HStack>
          {r.clip ? (
            <ClipPlayer clip={r.clip} label={`The ${r.prayer} Prayer`} />
          ) : (
            <Text font="caption">{u.same}</Text>
          )}
        </VStack>
      ))}
      <Text font="caption">{u.note}</Text>
    </VStack>
  );
}

type Page = { key: string; section: string; short: string; title: string; step?: GuideStep };

/** Every page of the guide in order, each knowing the part it belongs to. */
const PAGES: Page[] = (() => {
  const g = PRAYER_GUIDE;
  const of = (part: { title: string; short: string; steps: readonly GuideStep[] }) =>
    part.steps.map((step) => ({
      key: step.id,
      section: part.title,
      short: part.short,
      title: step.title,
      step,
    }));
  return [
    ...of(g.about),
    ...of(g.before),
    ...of(g.prayer),
    { key: "units", section: g.units.title, short: g.units.short, title: g.units.title },
    ...of(g.notes),
  ];
})();

/** The guide's parts in order, each with the pages it spans. */
const PARTS = PAGES.reduce<{ short: string; section: string; from: number; count: number }[]>(
  (parts, page, i) => {
    const last = parts[parts.length - 1];
    if (last && last.section === page.section) last.count += 1;
    else parts.push({ short: page.short, section: page.section, from: i, count: 1 });
    return parts;
  },
  [],
);

/**
 * Where the reader stands in the whole guide: one segment for each part, filled as far as the
 * reader has come and named beneath, the part open in the accent and those done in the second
 * ink (a check beside the name clipped it on a phone); then a dot for each step of the part open
 * now, each a way back or ahead to its step.
 */
function Progress({ at, onGo }: { at: number; onGo: (page: number) => void }) {
  const current = PARTS.find((p) => at >= p.from && at < p.from + p.count) ?? PARTS[0];
  if (!current) return null;
  const n = at - current.from + 1;
  return (
    <VStack spacing="sm">
      <meter
        className="sr-only"
        min={0}
        max={PAGES.length}
        value={at + 1}
        aria-label={PRAYER_GUIDE.title}
        aria-valuetext={`${at + 1} of ${PAGES.length}`}
      />
      <HStack spacing="xs" alignment="top" aria-hidden>
        {PARTS.map((part) => {
          const done = at >= part.from + part.count;
          const here = part === current;
          const share = done ? 1 : here ? (at - part.from + 1) / part.count : 0;
          return (
            <button
              key={part.section}
              type="button"
              tabIndex={-1}
              onClick={() => onGo(part.from)}
              className="flex min-w-0 flex-1 flex-col gap-xs text-start"
            >
              <span className="block h-xs w-full overflow-hidden rounded-pill bg-fill">
                <span
                  className="block h-full rounded-pill bg-accent"
                  style={{ width: `${share * 100}%` }}
                />
              </span>
              <Text
                as="span"
                font="caption"
                color={here ? "accent" : done ? "secondary" : "tertiary"}
                className="truncate"
              >
                {part.short}
              </Text>
            </button>
          );
        })}
      </HStack>
      <HStack spacing="sm">
        <HStack spacing="xs">
          {Array.from({ length: current.count }, (_, i) => {
            const page = current.from + i;
            const label = PAGES[page]?.title ?? "";
            return (
              <button
                key={label}
                type="button"
                aria-label={label}
                aria-current={page === at ? "step" : undefined}
                title={label}
                onClick={() => onGo(page)}
                className={cn(
                  "size-xs rounded-full", // tokens-allow: a step's dot is a circle, as the row's live dot is
                  page < at
                    ? "bg-accent"
                    : page === at
                      ? "bg-accent ring-2 ring-accent/40"
                      : "bg-fill",
                  focusRing,
                )}
              />
            );
          })}
        </HStack>
        <Text font="caption">{PRAYER_GUIDE.cta.place(n, current.count)}</Text>
      </HStack>
    </VStack>
  );
}

/**
 * What the guide holds, where it opens: every step under its part, each a row that opens the guide
 * at that step, so the whole prayer is seen at once and any step is one press away; then the whole
 * recording. A part of one page stands without a heading, since its row already says its name.
 */
function Contents({ onGo }: { onGo: (page: number) => void }) {
  return (
    <VStack spacing="md">
      <OptionList>
        {PARTS.map((part) => (
          <OptionGroup key={part.section} heading={part.count > 1 ? part.section : undefined}>
            {PAGES.slice(part.from, part.from + part.count).map((page, i) => (
              <Option
                key={page.key}
                title={page.title}
                leading={
                  <span aria-hidden className="flex size-icon-md [&>svg]:size-full">
                    {STEP_PICTURE[page.key]}
                  </span>
                }
                opens
                onClick={() => onGo(part.from + i)}
              />
            ))}
          </OptionGroup>
        ))}
      </OptionList>
      <Text font="caption">
        <TextLink href={PRAYER_RECORDING.work}>{PRAYER_GUIDE.whole}</TextLink>
      </Text>
    </VStack>
  );
}

/**
 * How to observe the Contact Prayer, under the prayer times: a call to action that opens the guide
 * in a sheet. The sheet opens on its contents, every step under its part, and a step opens from
 * there; within the steps Previous and Next move one at a time, and the sheet's own button goes
 * back to the contents. What it is, then before praying (the times, the ablution, the place and
 * direction, the intention), the prayer itself, how many units each prayer has, and a few things
 * good to know. Each step can play its moment of Dr. Rashad Khalifa's recording, Principles of
 * Contact Prayer. The address `#how-to-pray` opens it, so the guide can be shared.
 */
export function PrayerGuide() {
  const g = PRAYER_GUIDE;
  const [open, setOpen] = useState(false);
  // The step open, or null on the contents, where the guide begins.
  const [at, setAt] = useState<number | null>(null);
  // A verse opened from a step rises in the site's verse sheet (`SiteVerseSheets`), which stands
  // beneath any dialog; the guide steps aside while one is up and comes back on the same step.
  const covered = (quranQuery(new URLSearchParams(useAddressSearch())).open ?? []).length > 0;
  // Which way the reader last moved, so the step slides in from that side.
  const [way, setWay] = useState<"ahead" | "back">("ahead");
  // A new step starts at its top, wherever the last one was scrolled to.
  const body = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolled again each time the step changes.
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [at]);
  const go = (page: number) => {
    const to = Math.max(0, Math.min(PAGES.length - 1, page));
    setWay(at !== null && to < at ? "back" : "ahead");
    setAt(to);
  };
  useEffect(() => {
    if (window.location.hash === HASH) setOpen(true);
  }, []);
  const page = at === null ? undefined : PAGES[at];
  const last = at === PAGES.length - 1;
  const close = () => {
    setOpen(false);
    if (window.location.hash === HASH)
      history.replaceState(null, "", window.location.pathname + window.location.search);
  };
  const start = () => {
    setAt(null);
    setOpen(true);
  };
  return (
    <VStack width="sheet">
      <Card>
        <VStack spacing="sm">
          <Text as="h2" font="heading">
            {g.title}
          </Text>
          <Text>{g.cta.line}</Text>
          <HStack>
            <Button variant="primary" onClick={start}>
              {g.cta.action}
            </Button>
          </HStack>
        </VStack>
      </Card>
      <Sheet
        open={open && !covered}
        onClose={close}
        title={g.title}
        note={page?.section}
        // One height for the contents and every step, whatever each holds: the progress stays put
        // above, and a long step scrolls under it.
        scroll="child"
        fill
        actions={
          page ? (
            <SheetButton aria-label={g.cta.contents} onClick={() => setAt(null)}>
              <ListGlyph aria-hidden />
            </SheetButton>
          ) : undefined
        }
        footer={
          page && at !== null ? (
            <HStack spacing="sm">
              <Button onClick={() => go(at - 1)} disabled={at === 0}>
                <ChevronGlyph direction="back" aria-hidden />
                {g.cta.previous}
              </Button>
              <Spacer />
              {last ? (
                <Button variant="primary" onClick={close}>
                  {g.cta.done}
                </Button>
              ) : (
                <Button variant="primary" onClick={() => go(at + 1)}>
                  {g.cta.next}
                  <ChevronGlyph direction="right" aria-hidden />
                </Button>
              )}
            </HStack>
          ) : undefined
        }
      >
        {page && at !== null ? (
          <VStack spacing="lg" className="min-h-0 flex-1">
            <Progress at={at} onGo={go} />
            <div ref={body} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
              {/* Keyed by the page, so a clip left open on one step closes as the next opens. */}
              <VStack key={page.key} spacing="md" className="step-turn" data-way={way}>
                <HStack spacing="md">
                  {STEP_PICTURE[page.key] ? (
                    <Text
                      as="span"
                      aria-hidden
                      color="secondary"
                      className="flex size-hit-lg shrink-0 items-center justify-center rounded-control bg-fill [&>svg]:size-hit-sm"
                    >
                      {STEP_PICTURE[page.key]}
                    </Text>
                  ) : null}
                  <Text as="h3" font="title">
                    {page.title}
                  </Text>
                </HStack>
                {page.step ? <StepBody step={page.step} /> : <Units />}
              </VStack>
            </div>
          </VStack>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            <Contents onGo={go} />
          </div>
        )}
      </Sheet>
    </VStack>
  );
}
