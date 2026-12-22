"use client";

import { useEffect } from "react";

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

type Field = HTMLInputElement | HTMLTextAreaElement;

/**
 * The first field on screen that finds, in a part of the page: a search, or a section's Line, which
 * finds as it is typed in. The phone's or a hidden one is not.
 */
const fieldIn = (within: string) =>
  [
    ...document.querySelectorAll<Field>(
      `${within} input[type="search"], ${within} textarea[data-find]`,
    ),
  ].find((field) => !field.disabled && field.checkVisibility());

/**
 * `/` on the dashboard goes to the search nearest the work: the open sheet's, else the list's,
 * else Find a page. The site's own search keeps Cmd or Ctrl K, and `/` where no field is found.
 */
export function useFindKey() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (document.querySelector("dialog:modal")) return;
      const sheet = '.page-sheet[data-open="true"]';
      const field = document.querySelector(sheet)
        ? fieldIn(sheet)
        : (fieldIn("main") ?? fieldIn(".dashboard-frame"));
      if (!field) return;
      // Taken on the way down, before the site search's own listener opens over it.
      e.preventDefault();
      e.stopPropagation();
      field.focus();
      field.select();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
}
