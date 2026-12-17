"use client";

import { useEffect, useState } from "react";

/*
 * Reads a sheet makes in the browser, kept by key for as long as the page is open, so a verse's
 * sheet opened twice asks once. A failed read is forgotten, so opening the sheet again retries.
 */
const cache = new Map<string, Promise<unknown>>();
/** What each read came to, so a view of one already made shows it from its first paint. */
const values = new Map<string, unknown>();

function load<T>(key: string, read: () => Promise<T>): Promise<T> {
  const held = cache.get(key) as Promise<T> | undefined;
  if (held) return held;
  const p = read().then(
    (value) => {
      values.set(key, value);
      return value;
    },
    (error) => {
      cache.delete(key);
      throw error;
    },
  );
  cache.set(key, p);
  return p;
}

/**
 * Starts a read ahead of the view that shows it, under the key that view asks by, so the view
 * finds it done or in flight rather than starting from nothing.
 */
export const preload: <T>(key: string, read: () => Promise<T>) => Promise<T> = load;

/** A read in flight, its value, or its failure. */
type Async<T> = { state: "loading" } | { state: "done"; value: T } | { state: "failed" };

/**
 * The value `read` resolves to, by `key`: loading until it arrives, then done or failed. A new
 * key starts over; an answer for an old key that arrives late is dropped. No key reads nothing.
 */
export function useAsync<T>(key: string | null, read: () => Promise<T>): Async<T> {
  const [result, setResult] = useState<{ key: string | null; value: Async<T> }>({
    key: null,
    value: { state: "loading" },
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key is the read's identity
  useEffect(() => {
    if (key === null) return;
    let live = true;
    load(key, read).then(
      (value) => live && setResult({ key, value: { state: "done", value } }),
      () => live && setResult({ key, value: { state: "failed" } }),
    );
    return () => {
      live = false;
    };
  }, [key]);
  if (result.key === key) return result.value;
  return key !== null && values.has(key)
    ? { state: "done", value: values.get(key) as T }
    : { state: "loading" };
}
