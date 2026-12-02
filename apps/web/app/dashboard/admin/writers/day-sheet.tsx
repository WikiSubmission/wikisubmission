import "server-only";

import { PageSheetFooter } from "@ws/reader";
import { Fact, Facts, HStack, Text, VStack } from "@ws/ui";
import { Cited } from "../../../../components/cited";
import { StudyContent } from "../../../../components/day-study";
import { modelName } from "../../../../lib/ai/spend";
import { passageLabel, studyOf } from "../../../../lib/daily";
import { type Card, cardsOf } from "../../../../lib/daily/cards";
import { utcDay } from "../../../../lib/daily/days";
import { longDay } from "../../../../lib/format";
import { When } from "../../_frame/local-time";
import { SheetTitle } from "../../_frame/sheet-frame";
import { Group } from "../../_frame/tab-page";
import { JobPill } from "./day-list";
import { dayByDate, writerOverview } from "./reads";
import { Regenerate } from "./regenerate";
import { dayName, dayStanding, KIND_LABELS, liveJobs, type Writer } from "./writers";

/** A joined row's one column, whether the client gave it as an object or a list of one. */
const joined = <T,>(value: T | T[] | null | undefined): T | null =>
  (Array.isArray(value) ? value[0] : value) ?? null;

/** A card as written: its front, its back, and its verses, each opening in the reader. */
function CardLines({ card }: { card: Card }) {
  return (
    <VStack spacing="xs" className="items-start">
      <Text as="span" font="subhead" weight="semibold" color="primary">
        {card.front}
      </Text>
      <span>{card.back}</span>
      <HStack spacing="sm" wrap>
        {card.verses.map((k) => (
          <Cited key={k} value={k} />
        ))}
      </HStack>
    </VStack>
  );
}

/**
 * A day of the Daily reading in the sheet over the writers: its facts (kind, passage, cover, the
 * verse with its heading and reminder, who wrote it and whether a person edited it, and its live
 * job), then the study as the Daily reading shows it, then its cards as written, each deeper card
 * after the card it hangs from. Regenerate, or Write for a day not written, stands in the sheet's
 * foot.
 */
export async function DaySheet({ writer, target: date }: { writer: Writer; target: string }) {
  const [day, overview] = await Promise.all([dayByDate(date), writerOverview(writer.id)]);
  const standing = dayStanding(date, utcDay());
  const status = liveJobs(overview.jobs).get(date)?.status ?? null;
  const kind = day ? (KIND_LABELS[day.kind] ?? day.kind) : null;
  const regenerate = (
    <PageSheetFooter>
      <Regenerate
        writer={writer.id}
        day={{
          target: date,
          name: dayName(date),
          written: day !== null,
          edited: day ? day.edited_at !== null : false,
          standing,
          status,
        }}
      />
    </PageSheetFooter>
  );
  if (!day)
    return (
      <>
        <SheetTitle title="Not written" caption={longDay(date)} />
        {regenerate}
        <Facts label="Day">
          <Fact name="Date">{longDay(date)}</Fact>
          {status ? (
            <Fact name="Job">
              <JobPill status={status} />
            </Fact>
          ) : null}
        </Facts>
      </>
    );
  const verse = joined(day.verse);
  const cover = joined(day.cover);
  const study = studyOf(day.study);
  const cards = cardsOf(day.cards);
  return (
    <>
      <SheetTitle title={day.theme} caption={`${longDay(date)} · ${kind}`} />
      {regenerate}
      <VStack spacing="xl">
        <Facts label="Day">
          <Fact name="Kind">{kind}</Fact>
          <Fact name="Passage">{passageLabel(day.passage_from, day.passage_to) ?? "None"}</Fact>
          <Fact name="Cover">
            {day.cover_chapter
              ? `Sura ${day.cover_chapter}${cover?.title_english ? `, ${cover.title_english}` : ""}`
              : "None"}
          </Fact>
          <Fact name="Verse" long>
            <VStack spacing="xs" className="items-start">
              <Cited value={day.verse_id} />
              {verse?.english ? <span>{verse.english}</span> : null}
            </VStack>
          </Fact>
          <Fact name="Heading" long>
            {day.heading || "None"}
          </Fact>
          <Fact name="Reminder" long>
            {day.reminder}
          </Fact>
          <Fact name="Written by">
            {day.prompt_version
              ? `${modelName(day.model)}, ${day.prompt_version}`
              : modelName(day.model)}
          </Fact>
          <Fact name="Written">
            <When iso={day.written_at} />
          </Fact>
          <Fact name="Edited">
            <When iso={day.edited_at} empty="No" />
          </Fact>
          {status ? (
            <Fact name="Job">
              <JobPill status={status} />
            </Fact>
          ) : null}
        </Facts>
        <Group id="study" title="Study">
          {study ? (
            <VStack spacing="sm">
              <StudyContent study={study} />
              {study.further.length ? (
                <Facts label="Read on">
                  {study.further.map((r) => (
                    <Fact key={r.from} name={passageLabel(r.from, r.to) ?? r.from} long>
                      {r.why}
                    </Fact>
                  ))}
                </Facts>
              ) : null}
            </VStack>
          ) : (
            <Text font="subhead" color="secondary">
              No study written.
            </Text>
          )}
        </Group>
        <Group id="cards" title="Cards">
          {cards.length ? (
            <Facts label="Cards">
              {cards.flatMap((c, i) => [
                <Fact key={c.front} name={`Card ${i + 1}`} long>
                  <CardLines card={c} />
                </Fact>,
                ...c.deeper.map((d, j) => (
                  <Fact key={`${c.front} ${d.front}`} name={`Deeper ${i + 1}.${j + 1}`} long>
                    <CardLines card={d} />
                  </Fact>
                )),
              ])}
            </Facts>
          ) : (
            <Text font="subhead" color="secondary">
              No cards written.
            </Text>
          )}
        </Group>
      </VStack>
    </>
  );
}
