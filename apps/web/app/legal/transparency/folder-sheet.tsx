"use client";

import { ChevronGlyph, Grid, NavLink, SearchField, Sheet, Text, VStack } from "@ws/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { DriveFile } from "../../../lib/drive";
import type { PublicFolder } from "../../../lib/transparency";
import { DocumentTile, documentTitle, FOLDER_LABEL } from "./document-tile";

/** The address that opens a folder's sheet, `?open=statements`, so the sheet can be linked to. */
const OPEN = "open";

/**
 * The folder whose sheet a press here opened, so closing it goes back over that step rather than
 * leaving a second copy of the page for Back to land on. A sheet opened by its address has no step
 * of this page's behind it, and closing it replaces the address instead.
 */
let pushed: PublicFolder | null = null;

/**
 * A folder's heading as the way to all of it: its title with the chevron after it at the
 * heading's own scale, as the Quran page heads a row whose whole set opens in a sheet.
 */
export function FolderTitle({ folder }: { folder: PublicFolder }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <NavLink
      as="button"
      type="button"
      font="heading"
      color="primary"
      className="items-baseline gap-xs"
      onClick={() => {
        pushed = folder;
        router.push(`${pathname}?${OPEN}=${folder}`, { scroll: false });
      }}
    >
      {FOLDER_LABEL[folder]}
      <ChevronGlyph color="tertiary" className="heading-chevron" aria-hidden />
    </NavLink>
  );
}

/** Accents and case set aside, so "avril" or "APRIL" still finds its month. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Every file in a folder, newest first, as a grid of the shelf's tiles in a sheet, with a field
 * over it that finds them by name, each word typed somewhere in it. Open while the address names
 * the folder.
 */
export function FolderSheet({
  folder,
  documents,
}: {
  folder: PublicFolder;
  documents: DriveFile[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const open = useSearchParams().get(OPEN) === folder;
  const [query, setQuery] = useState("");
  // Closed by the browser's own Back, or left for another page: the step is spent.
  useEffect(() => {
    if (!open && pushed === folder) pushed = null;
  }, [open, folder]);
  useEffect(
    () => () => {
      if (pushed === folder) pushed = null;
    },
    [folder],
  );
  const words = plain(query).split(/\s+/).filter(Boolean);
  const shown = documents
    .map((document, index) => ({ document, index }))
    .filter(({ document }) => {
      const text = plain(`${documentTitle(folder, document)} ${document.name}`);
      return words.every((w) => text.includes(w));
    });
  const label = FOLDER_LABEL[folder];
  return (
    <Sheet
      open={open}
      onClose={() => {
        if (pushed === folder) {
          pushed = null;
          router.back();
        } else router.replace(pathname, { scroll: false });
        setQuery("");
      }}
      title={label}
      dismiss="close"
    >
      <VStack spacing="md">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder={folder === "statements" ? "Month or year" : "Name"}
          aria-label={`Find in ${label}`}
        />
        {shown.length ? (
          <Grid as="ul" base={2} cols={2} aria-label={label}>
            {shown.map(({ document, index }) => (
              <li key={document.id} className="flex min-w-0 flex-col">
                <DocumentTile folder={folder} document={document} index={index} />
              </li>
            ))}
          </Grid>
        ) : (
          <Text color="secondary">Nothing matches.</Text>
        )}
      </VStack>
    </Sheet>
  );
}
