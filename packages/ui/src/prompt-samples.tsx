"use client";

import { designTokens } from "@ws/tokens";
import { type AnimationEvent, type CSSProperties, useEffect, useState } from "react";
import { shuffle } from "./random.ts";

/** How long the prompt stands alone before the first sample, so a page settles first. */
const FIRST_AFTER_MS = designTokens.motion.duration.pause.ms;

export interface PromptSamplesProps {
  /** The prompt itself, which always stands: "Search". */
  lead: string;
  /** What might be typed after it, one at a time: "mercy", "2:255". */
  samples: readonly string[];
  /**
   * A key that opens the prompt with the platform's modifier: "K" reads "⌘K" on a Mac and
   * "Ctrl K" elsewhere. It takes every other turn after the samples, and only where there is a
   * keyboard to press it with.
   */
  shortcut?: string;
}

/** A fine pointer that hovers stands for a keyboard; a phone or a tablet on its own has neither. */
const KEYBOARD = "(hover: hover) and (pointer: fine)";

function keysFor(key: string) {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  return mac ? `⌘${key}` : `Ctrl ${key}`;
}

/**
 * A prompt that suggests what to type: the lead stands, and after it a sample types itself in,
 * letter by letter out of a blur, holds, and fades, then another, in a random order, each once
 * before any repeats and never the same twice running. It keeps the waiting star's time and its
 * letters, in the prompt's own quiet tone, so it invites without calling out. The samples are for
 * the eye: a screen reader hears the control's own name. They start on the client, after a pause,
 * and not at all with reduced motion, where the lead stands alone. With a `shortcut`, the keys
 * that open the prompt take a turn between samples, fading in whole in the same tone.
 */
export function PromptSamples({ lead, samples, shortcut }: PromptSamplesProps) {
  const [deck, setDeck] = useState<number[] | null>(null);
  const [at, setAt] = useState(0);
  const [keys, setKeys] = useState<string | null>(null);
  const [hinting, setHinting] = useState(false);

  useEffect(() => {
    if (samples.length === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => {
      setKeys(shortcut && window.matchMedia(KEYBOARD).matches ? keysFor(shortcut) : null);
      setDeck(shuffle(samples.length));
    }, FIRST_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [samples.length, shortcut]);

  const next = () => {
    if (!deck) return;
    if (keys && !hinting) return setHinting(true);
    setHinting(false);
    if (at + 1 < deck.length) return setAt(at + 1);
    // A new round, never opening on the sample that just closed the last.
    let fresh = shuffle(deck.length);
    while (deck.length > 1 && fresh[0] === deck[at]) fresh = shuffle(deck.length);
    setDeck(fresh);
    setAt(0);
  };

  const sample = deck ? samples[deck[at] ?? 0] : undefined;
  const end = (e: AnimationEvent<HTMLSpanElement>) => {
    if (e.target === e.currentTarget) next();
  };
  return (
    <>
      {lead}
      {hinting && keys ? (
        <span key={`keys:${at}`} aria-hidden className="prompt-sample" onAnimationEnd={end}>
          {" "}
          <span className="thinking-letter" style={{ "--i": 0 } as CSSProperties}>
            {keys}
          </span>
        </span>
      ) : sample ? (
        <span
          key={`${deck?.join()}:${at}`}
          aria-hidden
          className="prompt-sample"
          onAnimationEnd={end}
        >
          {" "}
          {Array.from(`“${sample}”`, (ch, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a letter's place is its identity here
            <span key={i} className="thinking-letter" style={{ "--i": i } as CSSProperties}>
              {ch}
            </span>
          ))}
        </span>
      ) : null}
    </>
  );
}
