import { Shelf, Text } from "@ws/ui";
import { getPublishedDocuments, type PublicFolder } from "../../../lib/transparency";
import { DocumentTile, FOLDER_LABEL } from "./document-tile";
import { FolderSheet, FolderTitle } from "./folder-sheet";

/** A folder that answered with nothing in it. */
const EMPTY: Record<PublicFolder, string> = {
  documents: "The first document will appear here when it is posted.",
  statements: "The first statement will appear here when it is posted.",
};

/**
 * A folder that did not answer: its variables are unset or Drive failed. Said as a fault, never as
 * an empty folder, on the page meant to show the records.
 */
const UNAVAILABLE = "This folder cannot be listed right now.";

/**
 * A folder's section heading: the way to its sheet of every file while it holds any, else its
 * title alone. The listing is the one the shelf reads, asked once a request.
 */
export async function FolderHeading({ folder }: { folder: PublicFolder }) {
  const documents = await getPublishedDocuments(folder);
  return documents?.length ? <FolderTitle folder={folder} /> : FOLDER_LABEL[folder];
}

/**
 * One of the public folders as a row of wide plain tiles (`DocumentTile`), newest first, with the
 * sheet of them all its heading opens. One sentence while a folder is empty, and another, with the
 * fault in the server's log, when it cannot be read.
 */
export async function PublishedDocuments({ folder }: { folder: PublicFolder }) {
  const documents = await getPublishedDocuments(folder);
  if (documents === null) return <Text>{UNAVAILABLE}</Text>;
  if (!documents.length) return <Text>{EMPTY[folder]}</Text>;
  return (
    <>
      <Shelf label={FOLDER_LABEL[folder]} size="extraLarge">
        {documents.map((document, index) => (
          <DocumentTile key={document.id} folder={folder} document={document} index={index} />
        ))}
      </Shelf>
      <FolderSheet folder={folder} documents={documents} />
    </>
  );
}
