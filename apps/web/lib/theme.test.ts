import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { designTokens } from "@ws/tokens";
import { followTheme, THEME_KEY, THEME_SCRIPT, type Theme } from "./theme.ts";

test("the first paint respects saved choices, then the system, then light", () => {
  for (const [saved, dark, expected] of [
    ["light", true, "light"],
    ["dark", false, "dark"],
    [null, true, "dark"],
    [null, false, "light"],
    ["invalid", true, "dark"],
    [null, undefined, "light"],
  ] as const) {
    const root = { dataset: {} as { theme?: Theme }, style: { colorScheme: "" } };
    let chrome = "";
    runInNewContext(THEME_SCRIPT, {
      localStorage: { getItem: () => saved },
      ...(dark === undefined ? {} : { matchMedia: () => ({ matches: dark }) }),
      document: {
        documentElement: root,
        querySelector: () => ({ setAttribute: (_key: string, value: string) => (chrome = value) }),
      },
    });
    assert.equal(root.dataset.theme, expected);
    assert.equal(root.style.colorScheme, expected);
    assert.equal(chrome, designTokens.color.page[expected]);
  }
});

test("blocked storage still allows the system theme before paint", () => {
  const root = { dataset: {} as { theme?: Theme }, style: {} };
  runInNewContext(THEME_SCRIPT, {
    localStorage: {
      getItem() {
        throw new Error("Storage unavailable");
      },
    },
    matchMedia: () => ({ matches: true }),
    document: { documentElement: root, querySelector: () => null },
  });
  assert.equal(root.dataset.theme, "dark");
});

test("system changes and other tabs update the theme while saved choices take priority", (t) => {
  const system = Object.assign(new EventTarget(), { matches: false });
  const window = Object.assign(new EventTarget(), { matchMedia: () => system });
  const root = { dataset: {} as { theme?: Theme }, style: {} };
  let saved: string | null = null;
  let blocked = false;
  const replacements = {
    window,
    document: { documentElement: root, querySelector: () => null },
    localStorage: {
      getItem: () => saved,
      setItem(_key: string, value: string) {
        if (blocked) throw new Error("Storage unavailable");
        saved = value;
      },
    },
  };
  for (const [key, value] of Object.entries(replacements)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const changes: Theme[] = [];
  const subscription = followTheme((theme) => changes.push(theme));
  assert.equal(root.dataset.theme, "light");
  system.matches = true;
  system.dispatchEvent(new Event("change"));
  assert.equal(root.dataset.theme, "dark");

  subscription.choose("light");
  assert.equal(saved, "light");
  system.dispatchEvent(new Event("change"));
  assert.equal(root.dataset.theme, "light");

  const storage = (key: string | null, newValue: string | null) =>
    window.dispatchEvent(Object.assign(new Event("storage"), { key, newValue }));
  storage("unrelated", "dark");
  assert.equal(root.dataset.theme, "light");
  storage(THEME_KEY, "dark");
  assert.equal(root.dataset.theme, "dark");
  system.matches = false;
  system.dispatchEvent(new Event("change"));
  assert.equal(root.dataset.theme, "dark");
  storage(null, null);
  assert.equal(root.dataset.theme, "light");

  blocked = true;
  subscription.choose("dark");
  system.dispatchEvent(new Event("change"));
  assert.equal(root.dataset.theme, "dark");

  subscription.stop();
  const count = changes.length;
  system.dispatchEvent(new Event("change"));
  storage(THEME_KEY, "light");
  assert.equal(changes.length, count);
});
