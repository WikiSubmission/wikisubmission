import "server-only";

import { EmptyState, Grid, VStack } from "@ws/ui";
import { quiet, running, stopped } from "../../../../lib/dashboard/index-runs";
import { count } from "../../../../lib/format";
import { Peak } from "../../_frame/peak";
import { agoParts } from "../../_frame/when";
import { ShareBar } from "./charts";
import { indexRuns, libraryMakeup, librarySources } from "./reads";
import { stateOf, toneAt } from "./state";

/**
 * What SubmissionAI answers from, as the Overview and the Shelves view both lead with it: four
 * tiles (the passages it reads, the readers on, the works indexed, how long since the indexer
 * ran, the last two rose when something is wrong) and the share of passages each Library section
 * holds.
 */
export async function LibraryFigures() {
  const [sources, runs, makeup] = await Promise.all([
    librarySources(),
    indexRuns(1),
    libraryMakeup(),
  ]);
  const on = sources.filter((s) => stateOf(s) !== "off");
  const passages = on.reduce((sum, s) => sum + (s.passages ?? 0), 0);
  const documents = sources.reduce((sum, s) => sum + (s.documents ?? 0), 0);
  const failed = sources.reduce((sum, s) => sum + (s.documents_failed ?? 0), 0);
  const [last] = runs;
  // The tile's numeral is the count alone; the unit and the run's standing make its note.
  // A run still going has no finish time; its start says how long it has run.
  const ended = last?.finished_at ?? last?.started_at ?? null;
  const since = ended ? agoParts(ended) : null;
  const indexer =
    !last || !since || !ended
      ? { value: "0", note: "Runs so far", bad: true }
      : running(last)
        ? { value: since.value, note: `${since.unit} since a run began, still going`, bad: false }
        : stopped(last)
          ? {
              value: since.value,
              note: `${since.unit} since the last run, which failed`,
              bad: true,
            }
          : quiet(ended)
            ? {
                value: since.value,
                note: `${since.unit} since the last run, two missed`,
                bad: true,
              }
            : { value: since.value, note: `${since.unit} since the last run, clean`, bad: false };
  // The library's makeup by the Library's own sections, as the shelves have them.
  const share = makeup
    .map((m, i) => ({
      id: m.section_slug,
      title: m.section_title,
      tone: toneAt(i),
      passages: Number(m.passages),
      sources: [`${count(Number(m.documents))} works`],
    }))
    .filter((g) => g.passages > 0);
  return (
    <VStack spacing="md">
      <Grid cols={4} base={2}>
        <Peak value={count(passages)} note="Passages the assistant reads" />
        <Peak
          value={count(on.length)}
          note={
            on.length < sources.length
              ? `Readers on, ${count(sources.length - on.length)} off`
              : "Readers on"
          }
        />
        <Peak
          danger={failed > 0}
          value={count(documents)}
          note={failed ? `Works indexed, ${count(failed)} not` : "Works indexed"}
        />
        <Peak value={indexer.value} note={indexer.note} danger={indexer.bad} />
      </Grid>
      {share.length ? (
        <ShareBar segments={share} total={passages} />
      ) : (
        <EmptyState>Nothing indexed yet. The indexer runs hourly.</EmptyState>
      )}
    </VStack>
  );
}
