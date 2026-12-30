"use client";

import { Menu, Option, OptionGroup, PlusGlyph } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { justMade } from "../../../../lib/dashboard/coded";
import { tried } from "../../../../lib/dashboard/refusals";
import { type Shelf, shelves } from "../../../../lib/studio";
import { useFlow } from "../../_frame/flow";
import { startAlbum } from "./actions";
import { collectionPage, homeHref } from "./links";
import type { Collection } from "./reads";
import { capital, keptBy } from "./yours";

/** How many of a group are named before the rest are left to the category's own page. */
const NAMED = 5;

/** A category's collections as they are chosen from: the viewer's, then what others opened. */
export function groupsOf<C extends Collection>(held: readonly C[]) {
  return [
    { title: "Yours", held: held.filter((c) => c.mine) },
    { title: "Open to others", held: held.filter((c) => !c.mine && (c.open || c.invited)) },
    { title: "Kept by others", held: held.filter((c) => !c.mine && !c.open && !c.invited) },
  ].filter((g) => g.held.length);
}

/**
 * The collection a file goes in is chosen before the file: one of the viewer's, one open to them,
 * or a new one, and its page is where files are added. Where there is nothing to choose from, a
 * new one is asked for at once.
 */
export function usePick(into: readonly Collection[]) {
  const { ask } = useFlow();
  const router = useRouter();
  const [at, setAt] = useState<{ shelf: Shelf; anchor: HTMLElement; trailing: boolean } | null>(
    null,
  );
  const start = (shelf: Shelf) =>
    ask({
      key: `new-${shelf}`,
      text: "New collection",
      ask: { prompt: `What is the new collection of ${shelves[shelf].toLowerCase()} called?` },
      save: async (title) => {
        const made = await tried(startAlbum(shelf, title));
        if (typeof made === "string") return made;
        if ("why" in made) return made.why;
        router.push(collectionPage(justMade(made.id)));
        return null;
      },
    });
  const held = at ? into.filter((c) => c.shelf === at.shelf) : [];
  const groups = groupsOf(held);
  const close = () => setAt(null);
  return {
    start,
    pick: (shelf: Shelf, anchor: HTMLElement, trailing = false) => {
      if (into.some((c) => c.shelf === shelf)) setAt({ shelf, anchor, trailing });
      else start(shelf);
    },
    menu: (
      <Menu
        anchor={at?.anchor ?? null}
        open={!!at}
        trailing={at?.trailing ?? false}
        onClose={close}
        aria-label="Which collection?"
      >
        {at ? (
          <>
            <OptionGroup>
              <Option
                leading={<PlusGlyph aria-hidden color="accent" />}
                title="New collection"
                onClick={() => {
                  close();
                  start(at.shelf);
                }}
              />
            </OptionGroup>
            {groups.map((g) => (
              <OptionGroup key={g.title} heading={g.title}>
                {g.held.slice(0, NAMED).map((c) => (
                  <Option
                    key={c.id}
                    href={collectionPage(c)}
                    title={c.title}
                    subtitle={c.mine ? undefined : capital(keptBy(c))}
                    onClick={close}
                  />
                ))}
              </OptionGroup>
            ))}
            {groups.some((g) => g.held.length > NAMED) ? (
              <OptionGroup>
                <Option
                  href={homeHref({ shelf: at.shelf })}
                  title={`All ${shelves[at.shelf].toLowerCase()}`}
                  opens
                  onClick={close}
                />
              </OptionGroup>
            ) : null}
          </>
        ) : null}
      </Menu>
    ),
  };
}
