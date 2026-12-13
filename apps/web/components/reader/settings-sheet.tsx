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
import { readsPaired } from "../../lib/reader/params";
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

type Screen = SettingsScreen;

const TITLES: Record<Screen, string> = {
  settings: "Languages",
  translation: "Translation",
  more: "More translations",
};

/** A list's heading: the way back to the settings. */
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
 * each choice applying at once. A sura's languages menu opens it on a list (Translation or More
 * translations); a results sheet's menu opens it whole. Translation, a list of the twelve with
 * their native names, and where verses stand as cards (not in Reading, which sets the primary
 * alone) More translations, a list to add and remove, each adding its verse text beneath the
 * primary in the order chosen. With each verse: Arabic, with Word by word beneath it while it is
 * on, Transliteration, Subtitles and Footnotes as switches. Then a Preview, one verse as the
 * reader draws it in these settings (`LanguagesPreview`). The recitation's
 * own choices are the player's (`RecitationSheet`). Every choice is one navigation that keeps the
 * place on the page.
 */
export function SettingsSheet({
  state,
  place,
  open,
  start = "settings",
  onClose,
  onApply,
}: {
  state: ReaderState;
  /** Where the reader is: Reading sets the primary language alone. */
  place: Place | { kind: "chat" };
  open: boolean;
  /** The screen it opens on. A list opened alone (from a sura's row) has no way back to the settings. */
  start?: Screen;
  onClose: () => void;
  /** Navigates to the applied state, so the frame can show it in flight. */
  onApply: (href: string) => void;
}) {
  const [screen, setScreen] = useState<Screen>(start);
  // Every opening starts on the screen asked for. Decided while rendering, so the sheet never
  // paints the last screen it showed first.
  const [opened, setOpened] = useState(open);
  if (opened !== open) {
    setOpened(open);
    if (open) setScreen(start);
  }

  // Moving between screens inside the dialog takes the focus along: into a list, its choice (or
  // the way back); back on the settings, the row that opened the list.
  const body = useRef<HTMLDivElement>(null);
  const left = useRef<Screen | null>(null);
  const show = (next: Screen) => {
    left.current = screen;
    setScreen(next);
  };
  useEffect(() => {
    const from = left.current;
    left.current = null;
    if (!from || !body.current) return;
    const target =
      screen === "settings"
        ? body.current.querySelector(`[data-opens="${from}"]`)
        : (body.current.querySelector('[aria-pressed="true"]') ??
          body.current.querySelector("button"));
    if (target instanceof HTMLElement) target.focus();
  }, [screen]);

  const reading = isReading(place);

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
  const toggleAlso = (id: Translation) =>
    go({
      ...state,
      also: state.also.includes(id) ? state.also.filter((x) => x !== id) : [...state.also, id],
    });

  const more = state.also.map((id) => TRANSLATIONS[id].label).join(", ") || "None";
  const others = entries.filter(([id]) => id !== state.primary);
  // A list opened alone closes once chosen from, as its way back would lead nowhere it came from.
  const back = () => (start === "settings" ? show("settings") : onClose());

  return (
    <Sheet open={open} onClose={onClose} title={TITLES[screen]}>
      <div ref={body} className="contents">
        {screen === "settings" ? (
          <>
            <OptionList>
              <OptionGroup heading="Translations">
                <Option
                  title="Translation"
                  value={TRANSLATIONS[state.primary].label}
                  opens
                  data-opens="translation"
                  onClick={() => show("translation")}
                />
                {reading ? null : (
                  <Option
                    title="More translations"
                    value={more}
                    opens
                    data-opens="more"
                    onClick={() => show("more")}
                  />
                )}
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
        ) : screen === "translation" ? (
          <>
            {start === "settings" ? <Back title={TITLES.translation} onBack={back} /> : null}
            <OptionList role="group" aria-label="Translation">
              {reading ? (
                <Option
                  title="Arabic"
                  subtitle="The original"
                  selected={state.original}
                  onClick={chooseOriginal}
                />
              ) : null}
              {entries.map(([id, t]) => (
                <Option
                  key={id}
                  title={t.label}
                  subtitle={native(t)}
                  selected={!(reading && state.original) && id === state.primary}
                  onClick={() => choosePrimary(id)}
                />
              ))}
            </OptionList>
          </>
        ) : (
          <>
            {start === "settings" ? <Back title={TITLES.more} onBack={back} /> : null}
            <OptionList role="group" aria-label="More translations">
              {others.map(([id, t]) => (
                <Option
                  key={id}
                  title={t.label}
                  subtitle={native(t)}
                  selected={state.also.includes(id)}
                  multiple
                  onClick={() => toggleAlso(id)}
                />
              ))}
            </OptionList>
          </>
        )}
      </div>
    </Sheet>
  );
}
