"use client";

import {
  Button,
  EllipsisGlyph,
  Menu,
  Option,
  OptionGroup,
  OptionList,
  ShareGlyph,
  useToast,
} from "@ws/ui";
import { useRef, useState } from "react";
import { shareLink } from "../../../../components/music/share-track";
import { InBar } from "../../bar-slot";
import { type Download, DownloadMenu, DownloadOptions } from "../../studio-downloads";

/**
 * What a collection's page does with all of it, in the bar before the search: every file saved, each
 * way to have them saying what arrives and how large it is, and the page's link shared. A phone keeps
 * the bar's room for the way back, so there they are one menu.
 */
export function CollectionActions({
  title,
  path,
  downloads,
}: {
  title: string;
  path: string;
  /** A recitation's chapters or its verses; for any other collection, its files. */
  downloads: readonly Download[];
}) {
  const { toast, show } = useToast();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const close = () => setOpen(false);
  const share = () =>
    void shareLink(`${window.location.origin}${path}`, title).then((said) => said && show(said));
  return (
    <>
      <InBar>
        <span className="contents max-md:hidden">
          <DownloadMenu variant="glass" downloads={downloads} />
          <Button variant="glass" onClick={share}>
            <ShareGlyph aria-hidden />
            Share
          </Button>
        </span>
        <span ref={anchor} className="inline-flex md:hidden">
          <Button
            variant="glass"
            aria-label="More"
            title="More"
            aria-haspopup="menu"
            aria-expanded={open}
            className="w-hit-sm px-0"
            onClick={() => setOpen((o) => !o)}
          >
            <EllipsisGlyph aria-hidden />
          </Button>
        </span>
      </InBar>
      <Menu anchor={anchor} open={open} onClose={close} aria-label="More">
        <OptionList>
          <OptionGroup>
            <DownloadOptions downloads={downloads} onChoose={close} />
            <Option
              title="Share"
              leading={<ShareGlyph aria-hidden />}
              onClick={() => {
                close();
                share();
              }}
            />
          </OptionGroup>
        </OptionList>
      </Menu>
      {toast}
    </>
  );
}
