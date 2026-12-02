import { atLeast } from "@ws/db";
import { STREAM_GROUPS, type StreamGroup, streamByKey, TEMPLATES } from "@ws/db/contract";
import { Fact, Facts, VStack } from "@ws/ui";
import { dayOf } from "../../../../../lib/format";
import { requireTool, toolMeta } from "../../../_frame/access";
import { Group } from "../../../_frame/tab-page";
import { quranDays, templateRows } from "../reads";
import { DayFact } from "./day-fact";
import { TemplateFact } from "./template-fact";

export const metadata = toolMeta("notification-content");

/**
 * What notifications say, in one place. The day's words first, since they change every day: two
 * days ahead to two weeks back by UTC, which a developer replaces before a day goes out. Then each
 * kind's title and body by group, the defaults the code ships or an admin's own, marked Edited,
 * each naming the fields its stream fills. Every device takes a change within a minute.
 */
export default async function Content() {
  const { tool, viewer } = await requireTool("notification-content");
  const editable = atLeast(viewer.role, tool.changes ?? tool.minimum);
  const [rows, days] = await Promise.all([templateRows(), quranDays()]);
  const groups = [...new Set(TEMPLATES.map((t) => streamByKey(t.stream)?.group))].filter(
    (g): g is StreamGroup => Boolean(g),
  );
  return (
    <VStack spacing="lg">
      <Group id="days" title="The day's words">
        <Facts label="The day's words">
          {days.map((d) => (
            <Fact key={d.date} name={dayOf(d.date)} long={Boolean(d.written)}>
              <DayFact day={d} name={dayOf(d.date)} />
            </Fact>
          ))}
        </Facts>
      </Group>
      {groups.map((group) => (
        <Group key={group} id={`templates-${group}`} title={STREAM_GROUPS[group].title}>
          <Facts label={STREAM_GROUPS[group].title}>
            {TEMPLATES.filter((t) => streamByKey(t.stream)?.group === group).map((t) => {
              const name = streamByKey(t.stream)?.title ?? t.stream;
              return (
                <Fact key={t.stream} name={name} long>
                  <TemplateFact
                    stream={t.stream}
                    name={name}
                    title={rows.get(t.stream)?.title ?? null}
                    body={rows.get(t.stream)?.body ?? null}
                    due={rows.get(t.stream)?.due ?? null}
                    defaults={{ title: t.title, body: t.body, due: "due" in t ? t.due : null }}
                    fields={t.fields}
                    editable={editable}
                  />
                </Fact>
              );
            })}
          </Facts>
        </Group>
      ))}
    </VStack>
  );
}
