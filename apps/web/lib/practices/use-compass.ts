"use client";

import { isQiblaMethod, type QiblaMethod } from "@ws/practices";
import { useCallback, useEffect, useRef, useState } from "react";
import { localStore } from "../storage";
import { QIBLA_STORE } from ".";

/**
 * The prayer direction's method picked in this browser, under the key the app keeps it by, or
 * null until one is (the city's region then decides, `qiblaMethod`).
 */
export function useQiblaMethod() {
  const [chosen, setChosen] = useState<QiblaMethod | null>(null);
  useEffect(() => {
    // Without storage the region decides.
    setChosen(localStore.read(QIBLA_STORE, (kept) => (isQiblaMethod(kept) ? kept : null)));
  }, []);
  const choose = (method: QiblaMethod) => {
    setChosen(method);
    // Without storage the choice still serves this visit.
    localStore.write(QIBLA_STORE, method);
  };
  return [chosen, choose] as const;
}

/** iOS Safari's orientation event, with the compass heading only it gives. */
type CompassEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };
type AskingEvent = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

export type CompassState =
  /** Not known until the page is in the browser. */
  | "reading"
  /** This device gives no heading: a computer, or a browser without the events. */
  | "none"
  /** iOS asks before it shares the heading, and only from a tap: `start` asks. */
  | "ask"
  /** The person said no, which only the browser's settings undo. */
  | "denied"
  /** Listening: the heading is null until the first reading comes. */
  | "on";

/**
 * Where the device points, from its compass, as the app's `Compass` reads it: iOS Safari's
 * compass heading where it gives one (after asking, from a tap), else the absolute orientation
 * other phones give, turned for a screen held on its side. `turned` follows the heading without
 * jumping at north, each reading adding the short way from the last, so a pointer turned by it
 * turns the short way round. A phone that has said nothing a few seconds after starting has no
 * compass.
 */
export function useCompass() {
  const [state, setState] = useState<CompassState>("reading");
  const [heading, setHeading] = useState<number | null>(null);
  const [turned, setTurned] = useState(0);
  const last = useRef<number | null>(null);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("DeviceOrientationEvent" in window))
      return setState("none");
    // A computer may carry the events and never fire them: only a hand-held screen is offered one.
    if (!window.matchMedia("(pointer: coarse)").matches) return setState("none");
    const asks = typeof (DeviceOrientationEvent as AskingEvent).requestPermission === "function";
    if (asks) return setState("ask");
    setState("on");
    setListening(true);
  }, []);

  useEffect(() => {
    if (!listening) return;
    const read = (e: Event) => {
      const event = e as CompassEvent;
      let raw: number | null = null;
      if (typeof event.webkitCompassHeading === "number") raw = event.webkitCompassHeading;
      else if (event.absolute && typeof event.alpha === "number") raw = 360 - event.alpha;
      if (raw === null) return;
      const value = (((raw + (screen.orientation?.angle ?? 0)) % 360) + 360) % 360;
      const before = last.current;
      last.current = value;
      setTurned((t) =>
        before === null ? value : t + ((((value - before + 540) % 360) + 360) % 360) - 180,
      );
      setHeading(value);
    };
    const kind =
      "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(kind, read);
    const silent = window.setTimeout(() => {
      if (last.current === null) setState("none");
    }, 4000);
    return () => {
      window.removeEventListener(kind, read);
      window.clearTimeout(silent);
    };
  }, [listening]);

  /** Asks iOS for the heading; it must be called from a tap. */
  const start = useCallback(async () => {
    const ask = (DeviceOrientationEvent as AskingEvent).requestPermission;
    if (!ask) return setListening(true);
    try {
      if ((await ask()) === "granted") {
        setState("on");
        setListening(true);
      } else setState("denied");
    } catch {
      setState("denied");
    }
  }, []);

  return { state, heading, turned, start };
}
