"use client";

import { ArrowOutGlyph, Button, EllipsisGlyph, Menu, Option, OptionList } from "@ws/ui";
import { useRef, useState } from "react";

export type Source = {
  href: string;
  /** Where it lives, as a reader knows the host: YouTube, Masjid Tucson. */
  label: string;
  /** The host, under a name an editor gave the link, where the name is not the host's. */
  host?: string | undefined;
};

/**
 * Where a work also lives, behind three dots at the end of its row of actions: each a choice that
 * opens the backup in a new tab. The work itself leads the row; its backups wait in a menu.
 */
export function SourcesMenu({ sources }: { sources: Source[] }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  if (sources.length === 0) return null;
  return (
    <>
      <span ref={anchor} className="inline-flex">
        <Button
          onClick={() => setOpen((o) => !o)}
          aria-label="Also at"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <EllipsisGlyph aria-hidden />
        </Button>
      </span>
      <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} aria-label="Also at">
        <OptionList>
          {sources.map((s) => (
            <Option
              key={s.href}
              as="a"
              href={s.href}
              target="_blank"
              rel="noreferrer"
              title={
                <span className="inline-flex items-center gap-xs">
                  {s.label}
                  <ArrowOutGlyph aria-hidden />
                </span>
              }
              subtitle={s.host}
              onClick={() => setOpen(false)}
            />
          ))}
        </OptionList>
      </Menu>
    </>
  );
}
