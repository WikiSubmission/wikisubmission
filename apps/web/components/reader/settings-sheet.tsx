"use client";

import { isTranslation, TRANSLATIONS, type Translation } from "@ws/quran";
import {
  ChevronGlyph,
  cn,
  focusRing,
  NavLink,
  Option,
  OptionGroup,
  OptionList,
  OptionSwitch,
  Sheet,
  Text,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { type Place, type ReaderState, readerHref, withSettings } from "../../lib/reader/href";
import {
  pairTranslations,
  placeBeside,
  type ReaderMode,
  readsPaired,
} from "../../lib/reader/params";
import type { SettingsScreen } from "../../lib/reader/settings";
import { LanguagesPreview } from "./languages-preview";

// The languages readers are offered: one still being written is left out.
export const entries = (
  Object.entries(TRANSLATIONS) as Array<[Translation, (typeof TRANSLATIONS)[Translation]]>
).filter(([id]) => isTranslation(id));

/** The native name beside a language, unless it is the same word. */
export const native = (t: (typeof TRANSLATIONS)[Translation]) =>
  t.native === t.label ? undefined : t.native;

/** Reading sets the primary alone, so the rest of the settings wait for the other modes. */
const isReading = (place: Place | { kind: "chat" }) =>
  place.kind === "chapter" && place.mode === "reading";

/**
 * Names what is on the page in reading order: the primary, the other translations, then Arabic
 * and its transliteration when shown. Up to three are spelled out; the rest fold into "& N more".
 * In Reading only the primary is on the page, so it alone is named.
 */
export const languagesLabel = (state: ReaderState, place: Place | { kind: "chat" }) => {
  const names = languageNames(state, isReading(place));
  const shown = names.slice(0, 3);
  const rest = names.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} & ${rest} more`;
  if (shown.length === 1) return shown[0];
  return `${shown.slice(0, -1).join(", ")} & ${shown.at(-1)}`;
};

/** What is on the page, in reading order: in Reading, the primary and the texts beside it. */
export const languageNames = (
  { primary, also, arabic, translit, pairs, original }: ReaderState,
  reading: boolean,
): string[] =>
  reading
    ? [
        TRANSLATIONS[primary].label,
        ...(readsPaired({ pairs, original }) ? pairs : []).map((p) =>
          p === "arabic" ? "Arabic" : p === "translit" ? "Transliteration" : TRANSLATIONS[p].label,
        ),
      ]
    : [
        TRANSLATIONS[primary].label,
        ...also.map((id) => TRANSLATIONS[id].label),
        ...(arabic ? ["Arabic"] : []),
        ...(translit ? ["Transliteration"] : []),
      ];

/** The sheet's screens: the two it opens on, and the list a row of either opens. */
type Screen = SettingsScreen | "primary" | "addition";

/** The languages read with the primary, by their place after it. */
const ORDINALS = [
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
];
const ordinal = (at: number) => ORDINALS[at] ?? "next";
const capital = (word: string) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

/** Every language offered, as one line under the rows that choose among them. */
const AVAILABLE = `Available in ${new Intl.ListFormat("en-US", { type: "conjunction" }).format(
  entries.map(([, t]) => t.label),
)}.`;

/** A list's heading: the way back to the screen that opened it. */
function Back({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <NavLink
      as="button"
      type="button"
      font="label-sm"
      color="secondary"
      onClick={onBack}
      className={cn("mb-sm inline-flex items-center gap-xs rounded-pill", focusRing)}
    >
      <ChevronGlyph className="rotate-180" aria-hidden />
      Languages
      <span className="sr-only">, back from {title}</span>
    </NavLink>
  );
}

/**
 * The reader's languages, as the app's reader holds them in its one menu: titled sections of rows,
 * each choice applying at once. The languages are rows by their place: Primary, the one read, then
 * Second, Third and on for each read with it, and a last row that adds the next, so the set grows
 * a language at a time and none is listed until its row is opened. Each row opens one list, the
 * languages with their native names, one choice, with None on a row already filled to give the
 * place up; in Reading the primary's list leads with the original Arabic, which stands alone. A
 * language read with the primary sets its verse text beneath it, or raised from a sura in
 * Reading, beside each paragraph. A sura's language button opens the sheet on these rows alone,
 * with a line under them naming every language offered; a results sheet's menu opens it whole,
 * the rows over With each verse: Arabic, with Word by word beneath it while it is on,
 * Transliteration, Subtitles and Footnotes as switches. Then a Preview, one verse as the reader
 * draws it in these settings (`LanguagesPreview`). The recitation's own choices are the player's
 * (`RecitationSheet`). Every choice is one navigation that keeps the place on the page. The
 * sheet stands at one height through its screens, so nothing moves as a list opens.
 */
export function SettingsSheet({
  state,
  place,
  open,
  start = "settings",
  mode,
  onClose,
  onApply,
}: {
  state: ReaderState;
  /** Where the reader is: Reading sets the primary language alone. */
  place: Place | { kind: "chat" };
  open: boolean;
  /** The screen it opens on, where its lists lead back. */
  start?: SettingsScreen;
  /** How the sura whose row raised it is laid out; otherwise the place says. */
  mode?: ReaderMode | undefined;
  onClose: () => void;
  /** Navigates to the applied state, so the frame can show it in flight. */
  onApply: (href: string) => void;
}) {
  const [screen, setScreen] = useState<Screen>(start);
  // The place among the languages read with the primary whose list is open.
  const [slot, setSlot] = useState(0);
  // Every opening starts on the screen asked for. Decided while rendering, so the sheet never
  // paints the last screen it showed first.
  const [opened, setOpened] = useState(open);
  // The layout it was raised for, kept while it closes so its rows stay as they were.
  const [raised, setRaised] = useState(mode);
  if (opened !== open) {
    setOpened(open);
    if (open) {
      setScreen(start);
      setRaised(mode);
    }
  }

  // Moving between screens inside the dialog takes the focus along: into a list, its choice (or
  // the way back); back from a list, the row that opened it.
  const body = useRef<HTMLDivElement>(null);
  const left = useRef<string | null>(null);
  const show = (next: Screen, at = 0) => {
    left.current = screen === "addition" ? `addition-${slot}` : screen;
    setScreen(next);
    setSlot(at);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: it runs when the screen changes, reading where it came from through the ref
  useEffect(() => {
    const from = left.current;
    left.current = null;
    if (!from || !body.current) return;
    const target =
      body.current.querySelector(`[data-opens="${from}"]`) ??
      body.current.querySelector('[aria-pressed="true"]') ??
      body.current.querySelector("button");
    if (target instanceof HTMLElement) target.focus();
  }, [screen]);

  const reading = raised ? raised === "reading" : isReading(place);

  // The address on screen in the new settings, so the sheets over the page and a results page's
  // extra rows stay as they were.
  const go = (next: ReaderState) => {
    if (readerHref(next) === readerHref(state)) return;
    onApply(withSettings(`${window.location.pathname}${window.location.search}`, next));
  };
  const choosePrimary = (id: Translation) => {
    go({ ...state, primary: id, also: state.also.filter((x) => x !== id), original: false });
    onClose();
  };
  // Reading may be read in the original Arabic; the translation stays chosen beneath it.
  const chooseOriginal = () => {
    go({ ...state, original: true });
    onClose();
  };
  // The others read with the primary: under each verse, or in Reading beside each paragraph.
  const chosen = reading ? pairTranslations(state.pairs) : state.also;
  const others = entries.filter(([id]) => id !== state.primary);
  // One more may be added, or a place given another language or given up, and the rows show it.
  const chooseAddition = (id: Translation | null) => {
    go(placeBeside(state, slot, id, reading ? "reading" : "verses"));
    show(start);
  };
  // Reading may be in the original Arabic, which stands alone: nothing reads with it.
  const original = reading && state.original;
  // The one read and the ones read with it, each a row naming what it holds and opening its list.
  const primaryRow = (
    <Option
      title="Primary"
      value={original ? "Arabic" : TRANSLATIONS[state.primary].label}
      opens
      data-opens="primary"
      onClick={() => show("primary")}
    />
  );
  const additionRows = (
    <>
      {chosen.map((id, at) => (
        <Option
          // A row is its place, whatever language holds it, so the focus stays when that changes.
          key={ordinal(at)}
          title={capital(ordinal(at))}
          value={TRANSLATIONS[id].label}
          opens
          data-opens={`addition-${at}`}
          onClick={() => show("addition", at)}
        />
      ))}
      {chosen.length < others.length ? (
        <Option
          title={`Add ${ordinal(chosen.length)} language`}
          opens
          data-opens={`addition-${chosen.length}`}
          onClick={() => show("addition", chosen.length)}
        />
      ) : null}
    </>
  );
  const additionTitle = `${capital(ordinal(slot))} language`;
  const title =
    screen === "primary" ? "Primary language" : screen === "addition" ? additionTitle : "Languages";
  // A list's way back leads to the screen the sheet opened on.
  const back = () => show(start);

  return (
    <Sheet open={open} onClose={onClose} title={title} fill>
      <div ref={body} className="contents">
        {screen === "settings" ? (
          <>
            <OptionList>
              <OptionGroup heading="Translations">
                {primaryRow}
                {reading ? null : additionRows}
              </OptionGroup>
              {reading ? null : (
                <OptionGroup heading="With each verse">
                  <OptionSwitch
                    title="Arabic"
                    checked={state.arabic}
                    onChange={(on) => go({ ...state, arabic: on })}
                  />
                  {state.arabic ? (
                    <OptionSwitch
                      title="Word by word"
                      subtitle="Each Arabic word over its meaning"
                      checked={state.words}
                      onChange={(on) => go({ ...state, words: on })}
                    />
                  ) : null}
                  <OptionSwitch
                    title="Transliteration"
                    checked={state.translit}
                    onChange={(on) => go({ ...state, translit: on })}
                  />
                  <OptionSwitch
                    title="Subtitles"
                    checked={state.subtitles}
                    onChange={(on) => go({ ...state, subtitles: on })}
                  />
                  <OptionSwitch
                    title="Footnotes"
                    checked={state.notes}
                    onChange={(on) => go({ ...state, notes: on })}
                  />
                </OptionGroup>
              )}
            </OptionList>
            {/* The verse stands on its own card, as in the reader, on the sheet rather than in the
              settings' panel. */}
            {reading ? null : (
              <section className="mt-md">
                {/* A heading of its own, stronger than the groups' captions: the verse is the
                    sheet's second part, not one more group of switches. */}
                <Text as="h3" font="heading" className="mb-sm">
                  Preview
                </Text>
                <LanguagesPreview state={state} />
              </section>
            )}
          </>
        ) : screen === "translations" ? (
          <>
            <OptionList>
              {primaryRow}
              {original ? null : additionRows}
            </OptionList>
            {/* Under the panel at the rows' inset, as a section's footer stands. */}
            <Text font="caption" className="mt-sm px-md">
              {AVAILABLE}
            </Text>
          </>
        ) : screen === "primary" ? (
          <>
            <Back title={title} onBack={back} />
            <OptionList role="group" aria-label={title}>
              {reading ? (
                <Option
                  title="Arabic"
                  subtitle="The original"
                  selected={original}
                  onClick={chooseOriginal}
                />
              ) : null}
              {entries.map(([id, t]) => (
                <Option
                  key={id}
                  title={t.label}
                  subtitle={native(t)}
                  selected={!original && id === state.primary}
                  onClick={() => choosePrimary(id)}
                />
              ))}
            </OptionList>
          </>
        ) : (
          <>
            <Back title={title} onBack={back} />
            <OptionList role="group" aria-label={title}>
              {/* A place already filled may be given up. */}
              {slot < chosen.length ? (
                <Option title="None" onClick={() => chooseAddition(null)} />
              ) : null}
              {others
                .filter(([id]) => chosen[slot] === id || !chosen.includes(id))
                .map(([id, t]) => (
                  <Option
                    key={id}
                    title={t.label}
                    subtitle={native(t)}
                    selected={chosen[slot] === id}
                    onClick={() => chooseAddition(id)}
                  />
                ))}
            </OptionList>
          </>
        )}
      </div>
    </Sheet>
  );
}
