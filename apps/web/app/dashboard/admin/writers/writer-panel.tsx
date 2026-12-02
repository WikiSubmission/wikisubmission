import "server-only";

import { AI_PROMPTS } from "@ws/db/contract";
import { TextLink, VStack } from "@ws/ui";
import { utcDay } from "../../../../lib/daily/days";
import { Group } from "../../_frame/tab-page";
import { promptsHref } from "../../developer/ai/links";
import { DayList } from "./day-list";
import { Jobs } from "./jobs";
import { dayLines, writerOverview } from "./reads";
import { WriterSettingsFacts } from "./settings";
import {
  dayName,
  dayStanding,
  isLive,
  liveJobs,
  type Writer,
  type WriterId,
  type WriterOverview,
  windowDays,
} from "./writers";

/**
 * Where a writer's instructions are edited: its prompts in SubmissionAI's editor, the first of
 * them in view, or the editor's head while none is registered yet.
 */
function instructionsHref(writer: Writer) {
  const first = AI_PROMPTS.find((p) => p.id.startsWith(writer.prompts));
  return first ? `${promptsHref}#prompt-${first.id}` : promptsHref;
}

/** The Daily reading's targets: the days from yesterday to the window's end, each as written and its live job. */
async function TodayTargets({ writer, overview }: { writer: Writer; overview: WriterOverview }) {
  const today = utcDay();
  const dates = windowDays(today, overview.settings.ahead);
  const lines = await dayLines(dates[0] as string, dates.at(-1) as string);
  const live = liveJobs(overview.jobs);
  return (
    <DayList
      writer={writer.id}
      days={dates.map((date) => {
        const day = lines.get(date) ?? null;
        return {
          target: date,
          name: dayName(date),
          day,
          written: day !== null,
          edited: day?.edited ?? false,
          standing: dayStanding(date, today),
          status: live.get(date)?.status ?? null,
        };
      })}
    />
  );
}

/**
 * Each writer's list of what it writes, by its id: a writer added to WRITERS names its own here,
 * which the type asks for, and the rest of the page serves it as it is.
 */
const TARGETS = {
  today: TodayTargets,
} satisfies Record<WriterId, typeof TodayTargets>;

/**
 * One writer whole: how it runs, with the way to its instructions, then what it writes from
 * yesterday to the window's end, then its latest jobs. Answers whether any job is live, so the
 * page reads again until none is.
 */
export async function writerPanel(writer: Writer) {
  const overview = await writerOverview(writer.id);
  const Targets = TARGETS[writer.id];
  return {
    live: overview.jobs.some((j) => isLive(j.status)),
    panel: (
      <VStack spacing="xl">
        <Group
          id={`writer-${writer.id}`}
          title={writer.title}
          aside={
            <TextLink href={instructionsHref(writer)} font="subhead">
              Instructions
            </TextLink>
          }
        >
          <WriterSettingsFacts
            writer={writer.id}
            title={writer.title}
            settings={overview.settings}
            spentToday={overview.spentToday}
          />
        </Group>
        <Group id={`writer-${writer.id}-targets`} title={writer.target.many}>
          <Targets writer={writer} overview={overview} />
        </Group>
        <Group id={`writer-${writer.id}-jobs`} title="Jobs">
          <Jobs writer={writer.id} jobs={overview.jobs} names={overview.names} />
        </Group>
      </VStack>
    ),
  };
}
