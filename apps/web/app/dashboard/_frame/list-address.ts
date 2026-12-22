"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** How long typing rests before the address takes the words: browsers cap how often it changes. */
const SETTLE_MS = 250;

/**
 * What a list filtered in the browser is narrowed to, kept in its address, so a reload, a shared
 * link and a return from another page show the same rows. The list stays narrowed behind a
 * record's sheet, whose address carries none of it. The address is replaced, never pushed: Back
 * leaves the list rather than undoing a filter. `set` takes the choices that changed, with
 * `typed` for a field's words, which wait for a pause.
 */
export function useListAddress<K extends string>(base: string, keys: readonly K[]) {
  const path = usePathname();
  const query = useSearchParams();
  const address = path === base ? query.toString() : null;
  const read = () =>
    Object.fromEntries(keys.map((key) => [key, query.get(key) ?? ""])) as Record<K, string>;
  const [values, setValues] = useState(read);
  const latest = useRef(values);
  // The address last read or written, so the list does not read back its own change.
  const known = useRef(address);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only another address is read again
  useEffect(() => {
    if (address === null || address === known.current || timer.current !== undefined) return;
    known.current = address;
    latest.current = read();
    setValues(latest.current);
  }, [address]);

  const write = () => {
    timer.current = undefined;
    // A record opened before the words settled: its address is not the list's to change.
    if (window.location.pathname !== base) return;
    const next = new URLSearchParams(window.location.search);
    for (const key of keys) {
      if (latest.current[key]) next.set(key, latest.current[key]);
      else next.delete(key);
    }
    known.current = next.toString();
    window.history.replaceState(null, "", next.size ? `${base}?${next}` : base);
  };
  const set = (change: Partial<Record<K, string>>, typed = false) => {
    latest.current = { ...latest.current, ...change };
    setValues(latest.current);
    clearTimeout(timer.current);
    if (typed) timer.current = setTimeout(write, SETTLE_MS);
    else write();
  };
  return [values, set] as const;
}
