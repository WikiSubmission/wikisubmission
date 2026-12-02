import { type RefObject, useEffect } from "react";

/*
 * A sheet's search, asked for by the link that opens it (a row's search glyph on the Quran's front
 * page, `data-find`): the link rule notes it in the tap, and the sheet's field takes the caret as
 * it arrives, as the chat's composer opens from the Ask card (`composer.ts`). Noted once and taken
 * once, so a sheet opened any other way arrives as it always has.
 */
let asked = false;

/**
 * The link rule notes, at every link it takes, whether that link asks for a find, so a find
 * asked for by a link whose sheet never arrived is not taken by the next sheet opened another way.
 */
export const noteFind = (find: boolean) => {
  asked = find;
};

/** Focuses the first field in `box` as it arrives, where a find was asked for. */
export function useFindOnArrival(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!asked) return;
    asked = false;
    box.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [box]);
}
