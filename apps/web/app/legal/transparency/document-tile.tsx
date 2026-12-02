import { DocumentGlyph, type GeometryTone, Text, TileLink } from "@ws/ui";
import type { DriveFile } from "../../../lib/drive";
import type { PublicFolder } from "../../../lib/transparency";

/**
 * The tones the tiles take in turn, so a row is told apart by color. Each row starts half the
 * ring on from the other, so the two rows never open on the same sequence.
 */
const TONES = ["indigo", "teal", "plum", "sage", "amber", "rose"] as const satisfies GeometryTone[];
const START: Record<PublicFolder, number> = { statements: 0, documents: TONES.length / 2 };
const toneAt = (folder: PublicFolder, index: number): GeometryTone =>
  TONES[(START[folder] + index) % TONES.length] ?? "indigo";

export const FOLDER_LABEL: Record<PublicFolder, string> = {
  documents: "Legal documents",
  statements: "Financial statements",
};

/** A statement named for its month, "2026-04", read as "April 2026"; any other name as it is. */
const monthName = (name: string) => {
  const match = name.match(/^(\d{4})-(\d{2})$/);
  if (!match) return name;
  return new Date(`${match[1]}-${match[2]}-01T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    timeZone: "UTC",
  });
};

/** What a file is called on its tile: a statement by its month, a document by its name. */
export const documentTitle = (folder: PublicFolder, document: DriveFile) =>
  folder === "statements" ? monthName(document.name) : document.name;

/**
 * A file as a wide plain tile, the tone alone, the title in strong white words at the head and the
 * document glyph at the foot's trailing corner, as the dashboard's tiles are set, a link to the
 * file where it is. `index` is its place in the folder, newest first, which keeps its tone the
 * same in the shelf and in the sheet of them all.
 */
export function DocumentTile({
  folder,
  document,
  index,
}: {
  folder: PublicFolder;
  document: DriveFile;
  index: number;
}) {
  return (
    <TileLink
      href={document.href}
      target="_blank"
      rel="noreferrer"
      seed={document.id}
      tone={toneAt(folder, index)}
      intensity="fill"
      plain
      className="aspect-gallery flex-col justify-between"
    >
      <Text as="h3" font="heading">
        {documentTitle(folder, document)}
      </Text>
      <DocumentGlyph className="size-icon-lg self-end" aria-hidden />
    </TileLink>
  );
}
