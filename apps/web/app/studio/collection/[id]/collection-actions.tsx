"use client";

import {
  Button,
  DownloadGlyph,
  EllipsisGlyph,
  FieldDialog,
  Menu,
  Option,
  OptionGroup,
  OptionList,
  Segmented,
  SegmentedItem,
  ShareGlyph,
  useToast,
} from "@ws/ui";
import { useRef, useState } from "react";
import { shareLink } from "../../../../components/music/share-track";
import { InBar } from "../../bar-slot";

/**
 * What a collection's page does with all of it, in the bar before the search: every file saved as
 * one ZIP, asked first since it may be large, and the page's link shared. A phone keeps the bar's
 * room for the way back, so there they are a menu.
 */
export function CollectionActions({
  title,
  path,
  download,
  holds,
  verses,
}: {
  title: string;
  path: string;
  /** Where all its files come from as one. */
  download: string;
  /** How many files that is, and how large: "114 graphics, 16 MB". */
  holds: string;
  /** A recitation's, saved by the verse instead: where from, and what it holds. */
  verses?: { download: string; holds: string } | undefined;
}) {
  const { toast, show } = useToast();
  const [asking, setAsking] = useState(false);
  const [byVerse, setByVerse] = useState(false);
  const chosen = byVerse && verses ? verses : { download, holds };
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const share = () =>
    void shareLink(`${window.location.origin}${path}`, title).then((said) => said && show(said));
  const save = () => {
    // Followed as a link that saves, so a failure is the browser's download's and the page stays.
    const link = document.createElement("a");
    link.href = chosen.download;
    link.download = "";
    link.click();
    setAsking(false);
  };
  return (
    <>
      <InBar>
        <span className="contents max-md:hidden">
          <Button variant="glass" aria-haspopup="dialog" onClick={() => setAsking(true)}>
            <DownloadGlyph aria-hidden />
            Download
          </Button>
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
      <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} aria-label="More">
        <OptionList>
          <OptionGroup>
            <Option
              title="Download"
              leading={<DownloadGlyph aria-hidden />}
              onClick={() => {
                setOpen(false);
                setAsking(true);
              }}
            />
            <Option
              title="Share"
              leading={<ShareGlyph aria-hidden />}
              onClick={() => {
                setOpen(false);
                share();
              }}
            />
          </OptionGroup>
        </OptionList>
      </Menu>
      <FieldDialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Download this collection"
        note={`${chosen.holds}, as one ZIP file.`}
        saveLabel="Download"
        onSave={save}
      >
        {verses ? (
          <Segmented aria-label="Files" className="self-start">
            {(["A file a sura", "A file a verse"] as const).map((label, i) => (
              <SegmentedItem
                key={label}
                as="button"
                type="button"
                selected={byVerse === (i === 1)}
                onClick={() => setByVerse(i === 1)}
              >
                {label}
              </SegmentedItem>
            ))}
          </Segmented>
        ) : null}
      </FieldDialog>
      {toast}
    </>
  );
}
