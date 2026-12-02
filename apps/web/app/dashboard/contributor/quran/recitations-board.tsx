import "server-only";

import { DockMark } from "@ws/reader";
import { Meter, Pill, Table, TableRow, Text } from "@ws/ui";
import { count } from "../../../../lib/format";
import {
  languageLabel,
  languageMark,
  RECITATION_LANGUAGES,
} from "../../../../lib/quran/recitations";
import { AddRecitation } from "./add-recitation";
import { recitationHref } from "./links";
import { recitations } from "./reads";

/** A language's place in the order the reader offers them: Arabic, then each translation. */
const rank = (language: string) => {
  const i = RECITATION_LANGUAGES.findIndex((l) => l.id === language);
  return i === -1 ? RECITATION_LANGUAGES.length : i;
};

/**
 * The Quran's recitations by language (Arabic first, then each translation) and then by name:
 * each reciter after its language's two letters boxed, as the player marks it, and how many verses
 * have their file. A recitation readers hear carries no mark; one they do not says Not live beside
 * its reciter, or Ready to go live once every verse has its file. One is added by its language,
 * the reciter's name and a short name; its files are added on its sheet.
 */
export async function RecitationsBoard() {
  const { verses, list: kept } = await recitations();
  const list = [...kept].sort(
    (a, b) => rank(a.language) - rank(b.language) || a.name.localeCompare(b.name),
  );
  const add = <AddRecitation />;
  return (
    <Table
      label="Recitations"
      columns={[
        { key: "name", header: "Reciter" },
        { key: "progress", header: "Files", size: "flex", wide: true },
        { key: "verses", header: "Verses", kind: "mono", alignment: "trailing" },
      ]}
      toolbar={list.length ? <div>{add}</div> : undefined}
      empty="No recitations yet."
      emptyAction={add}
    >
      {list.map((r) => (
        <TableRow
          key={r.id}
          href={recitationHref(r.id)}
          cells={{
            name: (
              <span className="flex min-w-0 items-center gap-xs">
                <DockMark label={languageLabel(r.language)}>{languageMark(r.language)}</DockMark>
                <span className="truncate">{r.name}</span>
                {r.in_progress ? (
                  <Pill size="small" tone={r.published ? "wash" : "quiet"} className="shrink-0">
                    <Text as="span" font="badge" color={r.published ? "accent" : "secondary"}>
                      {r.published ? "Live, in progress" : "In progress"}
                    </Text>
                  </Pill>
                ) : r.published ? null : r.held >= verses ? (
                  <Pill size="small" tone="wash" className="shrink-0">
                    <Text as="span" font="badge" color="accent">
                      Ready to go live
                    </Text>
                  </Pill>
                ) : (
                  <Pill size="small" className="shrink-0">
                    <Text as="span" font="badge" color="secondary">
                      Not live
                    </Text>
                  </Pill>
                )}
              </span>
            ),
            progress: (
              <span className="block w-full">
                <Meter
                  label={`${r.name}, verses with a file`}
                  value={r.held}
                  max={verses}
                  surface="page"
                />
              </span>
            ),
            verses: r.held >= verses ? count(verses) : `${count(r.held)} of ${count(verses)}`,
          }}
        />
      ))}
    </Table>
  );
}
