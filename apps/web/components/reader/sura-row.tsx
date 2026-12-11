"use client";

import { TRANSLATIONS, type Translation } from "@ws/quran";
import { PageSheetRow, PageSheetRowTrail } from "@ws/reader";
import {
  Button,
  ChevronGlyph,
  EyeGlyph,
  GlobeGlyph,
  Menu,
  Option,
  OptionGroup,
  OptionList,
  OptionSwitch,
  Text,
} from "@ws/ui";
import { useRef, useState } from "react";
import type { ReaderState } from "../../lib/reader/href";
import type { ReaderMode } from "../../lib/reader/params";
import { applySettings, openSettings } from "../../lib/reader/settings";
import { ModeSwitch } from "./mode-switch";
import { entries, native } from "./settings-sheet";

/**
 * A sura's second row: the modes at the leading end, as a toolbar's first item, in line with the
 * name above; then at the trailing end, together, the language the verses are read in and Show,
 * what each verse carries besides (in Verses; Reading sets the language alone, so it has no
 * Show). Where the row has room (from the narrow breakpoint up) the modes stand at its center
 * instead, the other two still together at the trailing end; where it shares the bar's one row
 * (a wide page) those two stand at the bar's trailing end, a capsule beside Play and the menu.
 * One height throughout.
 */
export function SuraRow({
  state,
  mode,
  chapter,
  verses,
  onChoose,
}: {
  state: ReaderState;
  mode: ReaderMode;
  chapter: number;
  verses: number;
  /** In a sheet over the page, the sheet changes its own layout (`ModeSwitch`). */
  onChoose?: (mode: ReaderMode) => void;
}) {
  const settings = (
    <>
      <LanguageButton state={state} original={mode === "reading" && state.original} />
      {mode === "reading" ? null : <ShowMenu state={state} />}
    </>
  );
  return (
    <PageSheetRow
      aria-label="Mode, language and what each verse shows"
      dir="ltr"
      className="justify-between md:grid md:grid-cols-[1fr_auto_1fr]"
    >
      <span className="flex shrink-0 md:col-start-2">
        <ModeSwitch
          state={state}
          selected={mode}
          chapter={chapter}
          verses={verses}
          {...(onChoose ? { onChoose } : {})}
        />
      </span>
      <span className="page-sheet-row-own">
        <span className="flex min-w-0 items-center justify-end gap-xs md:col-start-3">
          {settings}
        </span>
      </span>
      {/* On a wide page the row stands between the name and the controls, so these two move to
          the bar's trailing end, as one capsule beside Play and the menu. */}
      <PageSheetRowTrail>{settings}</PageSheetRowTrail>
    </PageSheetRow>
  );
}

/**
 * The language the verses are read in: the globe, then its name on a desk or its code on a phone,
 * and a press opens the list of translations to choose from, Reading's with the original Arabic
 * first.
 */
function LanguageButton({ state, original }: { state: ReaderState; original: boolean }) {
  const language = original ? { label: "Arabic", lang: "ar" } : TRANSLATIONS[state.primary];
  return (
    <span className="inline-flex min-w-0">
      <Button
        variant="glass"
        aria-label={`Language: ${language.label}`}
        title="Language"
        aria-haspopup="dialog"
        className="min-w-0"
        onClick={() => openSettings("translation")}
      >
        <GlobeGlyph aria-hidden />
        <span className="truncate uppercase md:hidden">{language.lang}</span>
        <span className="truncate max-md:hidden">{language.label}</span>
        <ChevronGlyph direction="down" color="tertiary" aria-hidden />
      </Button>
    </span>
  );
}

/**
 * What each verse shows besides its translation, as one menu: the Arabic, set as a line or, with
 * Word by word beneath it, each word over its meaning; its transliteration; the subtitles and the
 * footnotes; and more translations beneath. The button is the eye, as the language's is the globe,
 * with Show beside it on a desk, and counts every switch that is on (the Arabic once however it is
 * set, each more translation once), so the number matches what the menu shows.
 */
function ShowMenu({ state }: { state: ReaderState }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  // The other translations unfold in the menu, as the app's menu unfolds them.
  const [unfolded, setUnfolded] = useState(false);
  const toggleAlso = (id: Translation) =>
    applySettings({
      ...state,
      also: state.also.includes(id) ? state.also.filter((x) => x !== id) : [...state.also, id],
    });
  const more = state.also.map((id) => TRANSLATIONS[id].label).join(", ") || "None";
  const on = [
    state.arabic && (state.words ? "Arabic word by word" : "Arabic"),
    state.translit && "Transliteration",
    state.subtitles && "Subtitles",
    state.notes && "Footnotes",
    ...state.also.map((id) => TRANSLATIONS[id].label),
  ].filter((x): x is string => Boolean(x));
  return (
    <>
      {/* The button takes no ref; the menu hangs from the span around it. */}
      <span ref={anchor} className="inline-flex min-w-0">
        <Button
          variant="glass"
          aria-label={on.length ? `Show: ${on.join(", ")}` : "Show"}
          title="What each verse shows"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <EyeGlyph aria-hidden />
          <span className="max-md:hidden">Show</span>
          {on.length ? (
            <Text as="span" font="label-sm" color="secondary" className="tabular-nums">
              {on.length}
            </Text>
          ) : null}
          <ChevronGlyph direction="down" color="tertiary" aria-hidden />
        </Button>
      </span>
      <Menu
        anchor={anchor}
        open={open}
        onClose={() => {
          setOpen(false);
          // Reopened, the menu starts folded, as it first opened.
          setUnfolded(false);
        }}
        aria-label="With each verse"
        trailing
        wide
      >
        <OptionList>
          <OptionGroup heading="With each verse">
            <OptionSwitch
              title="Arabic"
              checked={state.arabic}
              onChange={(arabic) => applySettings({ ...state, arabic })}
            />
            {state.arabic ? (
              <OptionSwitch
                title="Word by word"
                subtitle="Each Arabic word over its meaning"
                checked={state.words}
                onChange={(words) => applySettings({ ...state, words })}
              />
            ) : null}
            <OptionSwitch
              title="Transliteration"
              checked={state.translit}
              onChange={(translit) => applySettings({ ...state, translit })}
            />
            <OptionSwitch
              title="Subtitles"
              checked={state.subtitles}
              onChange={(subtitles) => applySettings({ ...state, subtitles })}
            />
            <OptionSwitch
              title="Footnotes"
              checked={state.notes}
              onChange={(notes) => applySettings({ ...state, notes })}
            />
            <Option
              title="More translations"
              value={unfolded ? undefined : more}
              opens
              expanded={unfolded}
              onClick={() => setUnfolded((u) => !u)}
            />
            {unfolded
              ? entries
                  .filter(([id]) => id !== state.primary)
                  .map(([id, t]) => (
                    <Option
                      key={id}
                      title={t.label}
                      subtitle={native(t)}
                      selected={state.also.includes(id)}
                      multiple
                      className="ps-lg"
                      onClick={() => toggleAlso(id)}
                    />
                  ))
              : null}
          </OptionGroup>
        </OptionList>
      </Menu>
    </>
  );
}
