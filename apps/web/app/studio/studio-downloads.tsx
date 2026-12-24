"use client";

import { Button, ChevronGlyph, DownloadGlyph, Menu, Option, OptionList } from "@ws/ui";
import { type ComponentProps, useRef, useState } from "react";

/** One way to save something: what it is, what comes down, and from where. */
export interface Download {
  /** "Full chapter". */
  title: string;
  /** "One MP3, 38 MB". */
  says: string;
  href: string;
}

/** Each way to save it as a row of a menu, which says what will arrive before it is pressed. */
export const DownloadOptions = ({
  downloads,
  onChoose,
}: {
  downloads: readonly Download[];
  onChoose: () => void;
}) =>
  downloads.map(({ title, says, href }) => (
    <Option
      key={title}
      as="a"
      href={href}
      download
      leading={<DownloadGlyph aria-hidden />}
      title={title}
      subtitle={says}
      onClick={onChoose}
    />
  ));

/** Download, for what can be had in more than one form: a press asks which. */
export function DownloadMenu({
  downloads,
  ...look
}: { downloads: readonly Download[] } & Pick<ComponentProps<typeof Button>, "variant" | "size">) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <span ref={anchor} className="inline-flex">
        <Button
          {...look}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <DownloadGlyph aria-hidden />
          Download
          <ChevronGlyph direction="down" aria-hidden />
        </Button>
      </span>
      <Menu anchor={anchor} open={open} onClose={close} aria-label="Download">
        <OptionList>
          <DownloadOptions downloads={downloads} onChoose={close} />
        </OptionList>
      </Menu>
    </>
  );
}
