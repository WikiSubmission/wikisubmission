"use client";

import type { LibrarySection } from "@ws/db";
import { NO_WORDS } from "@ws/db/contract";
import { Button, Card, HStack, Menu, Option, OptionList, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { justMade } from "../../../../lib/dashboard/coded";
import { tried } from "../../../../lib/dashboard/refusals";
import { linkHostable } from "../../../../lib/library/files";
import { FlowPart, useFlow } from "../../_frame/flow";
import { UploadCard } from "../../_frame/flow/upload-card";
import { useUnsaved } from "../../_frame/unsaved";
import { hostLink } from "./actions/sources";
import { type Added, addWork, type SourceInput } from "./actions/works";
import { extractText, FILE_TYPES, storeFile } from "./files";
import { workHref, worksHref } from "./links";
import { linkSource, readable, titleFromFile, titleFromLink } from "./naming";

/** Where a work goes, asked before anything else: a section, and in it a series. */
export function StartAdding({ sections }: { sections: readonly LibrarySection[] }) {
  const router = useRouter();
  const [at, setAt] = useState<{ section: LibrarySection; anchor: HTMLElement } | null>(null);
  const go = (href: string) => {
    setAt(null);
    router.push(href, { scroll: false });
  };
  return (
    <Card className="rounded-sheet p-md">
      <VStack spacing="md">
        <Text as="h2" font="heading">
          Where does it go?
        </Text>
        <HStack role="group" aria-label="Section" spacing="xs" wrap>
          {sections.map((section) => (
            <Button
              key={section.id}
              aria-haspopup={section.series.length ? "dialog" : undefined}
              onClick={(e) =>
                section.series.length
                  ? setAt({ section, anchor: e.currentTarget })
                  : go(worksHref(section.slug))
              }
            >
              {section.title}
            </Button>
          ))}
        </HStack>
      </VStack>
      <Menu
        anchor={at?.anchor ?? null}
        open={!!at}
        onClose={() => setAt(null)}
        aria-label="Which series?"
      >
        <OptionList>
          {at?.section.series.map((series) => (
            <Option
              key={series.id}
              title={series.title}
              onClick={() => go(worksHref(at.section.slug, series.slug))}
            />
          ))}
        </OptionList>
      </Menu>
    </Card>
  );
}

/**
 * Where works are added to the shelf in view: files dropped or chosen, or a link or a title alone.
 * Each becomes an unlisted work named for its file, one at a time, and one that fails leaves the
 * rest alone. One opens on its page; several are listed here to be opened in turn.
 */
export function AddWorks({ shelf }: { shelf: { id: string; title: string } }) {
  const { say, ask } = useFlow();
  const router = useRouter();
  const [now, setNow] = useState<string | null>(null);
  const [done, setDone] = useState<ReadonlyArray<{ id: string; title: string }>>([]);
  useUnsaved(now !== null);

  /** Adds one work, and reads its file where there are words in it to read. */
  const add = async (title: string, source: SourceInput | null): Promise<Added | string> => {
    const added = await tried(addWork(shelf.id, title, source));
    if (typeof added === "string") return added;
    if ("error" in added) return added.error;
    if (added.resource && source?.storage_path && readable(source)) {
      setNow(`Reading ${title}`);
      const why = await tried(extractText(added.work, added.resource, added.revision));
      // Its page offers the reading again where it failed; a scan has nothing to read.
      if (why && why !== NO_WORDS) console.warn("library: not read", added.work, why);
    }
    return added;
  };

  const bring = async (files: File[]) => {
    const made: { id: string; title: string }[] = [];
    const failed: string[] = [];
    for (const [i, file] of files.entries()) {
      setNow(`Sending ${files.length > 1 ? `${i + 1} of ${files.length}, ` : ""}${file.name}`);
      const source = await storeFile(file).catch(() => "It was not sent. Try again.");
      const title = titleFromFile(file.name);
      const added = typeof source === "string" ? source : await add(title, source);
      if (typeof added === "string") failed.push(`${file.name}: ${added}`);
      else {
        made.push({ id: added.work, title });
        if (added.problem) failed.push(`${file.name}: ${added.problem}`);
      }
    }
    setNow(null);
    const [first] = made;
    if (failed.length)
      say(
        failed.length === 1
          ? (failed[0] ?? "")
          : `${failed.length} files were not added. ${failed[0]}`,
        "danger",
      );
    else if (first && made.length === 1) return router.push(workHref(justMade(first.id)));
    if (made.length) setDone((was) => [...made, ...was]);
    router.refresh();
  };

  const withoutFile = () =>
    ask({
      key: "without-a-file",
      text: "Link or title",
      ask: { prompt: "Paste its link, or say its title" },
      save: async (said) => {
        const linked = /^https?:\/\/\S+$/i.test(said);
        if (linked && !(/^https:/i.test(said) && URL.canParse(said)))
          return "Add a link that starts with https://.";
        const added = await add(
          linked ? titleFromLink(said) : said,
          linked ? linkSource(said) : null,
        );
        if (typeof added === "string") return added;
        // A link to a file is hosted here at once, the link staying as its backup. Its page says
        // where no copy is, and offers it again.
        if (linked && added.resource && linkHostable(said)) {
          const why = await tried(hostLink(added.work, added.revision, added.resource));
          if (why) console.warn("library: not hosted", added.work, why);
        }
        setNow(null);
        router.push(workHref(justMade(added.work)));
        return added.problem;
      },
    });

  return (
    <>
      <UploadCard
        title={`Add to ${shelf.title}`}
        note={now ?? "PDF, text, subtitles, audio or video, at most 100 MB each."}
        action="Add files"
        also={
          <Button size="large" disabled={now !== null} onClick={withoutFile}>
            Link or title
          </Button>
        }
        busy={now !== null}
        accept={FILE_TYPES}
        multiple
        bring={(files) => void bring(files)}
      />
      {done.length ? (
        <FlowPart title="Just added">
          <OptionList aria-label="Just added">
            {done.map((w) => (
              <Option key={w.id} href={workHref(justMade(w.id))} title={w.title} opens />
            ))}
          </OptionList>
        </FlowPart>
      ) : null}
    </>
  );
}
