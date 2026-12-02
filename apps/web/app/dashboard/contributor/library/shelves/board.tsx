import "server-only";

import { libraryCounts, libraryShelves } from "@ws/db";
import { EditGlyph, GlyphLink, HStack, VStack } from "@ws/ui";
import { authClient } from "../../../../../lib/auth/server";
import { readAll } from "../../../../../lib/dashboard/read-all";
import { AddRecord } from "../../../_frame/add-record";
import { FoundTable } from "../../../_frame/found-table";
import { Group } from "../../../_frame/tab-page";
import { TrailAside } from "../../../_frame/tool-panel";
import { addAuthor } from "../actions/authors";
import { addSection, addSeries } from "../actions/shelves";
import { addTopic } from "../actions/topics";
import { authorHref, shelfHref, topicHref } from "../links";
import { SortedShelves } from "./sorted-shelves";

/**
 * Shelves: how the Library is arranged. Each section under its heading, with the grip that drags
 * it into place among the sections, the pencil that opens it and the plus that adds a series to
 * it, then its series as a table, each dragged into place by its grip, with how many works it
 * holds and how it sorts them; a section without series holds its works itself. Then the topics
 * works are filed under, and the authors they are credited to. + Section stands at the trail's
 * trailing end.
 */
export async function ShelvesBoard() {
  const db = await authClient();
  const [sections, counts, filed, topics, credited, authors] = await Promise.all([
    libraryShelves(db),
    libraryCounts(db),
    readAll((from, to) =>
      db
        .from("library_work_topics")
        .select("topic_id")
        .order("work_id")
        .order("topic_id")
        .range(from, to),
    ),
    db.from("library_topics").select("id,title").order("title").limit(500),
    readAll((from, to) =>
      db
        .from("library_work_authors")
        .select("author_id")
        .order("work_id")
        .order("author_id")
        .range(from, to),
    ),
    db.from("library_authors").select("id,name").order("name").limit(500),
  ]);
  if (topics.error) throw topics.error;
  if (authors.error) throw authors.error;
  const perTopic: Record<string, number> = {};
  for (const f of filed) perTopic[f.topic_id] = (perTopic[f.topic_id] ?? 0) + 1;
  const perAuthor: Record<string, number> = {};
  for (const c of credited) perAuthor[c.author_id] = (perAuthor[c.author_id] ?? 0) + 1;
  return (
    <>
      <TrailAside>
        <AddRecord
          label="Section"
          field="Section"
          placeholder="Archives"
          primary
          add={addSection}
        />
      </TrailAside>
      <VStack spacing="lg">
        <SortedShelves
          sections={sections}
          counts={counts}
          asides={Object.fromEntries(
            sections.map((s) => [
              s.id,
              <HStack key={s.id} spacing="xs">
                <GlyphLink href={shelfHref(s.id)} aria-label={`Change ${s.title}`}>
                  <EditGlyph />
                </GlyphLink>
                <AddRecord
                  label={`Add a series to ${s.title}`}
                  field="Series"
                  glyph
                  add={addSeries.bind(null, s.id)}
                />
              </HStack>,
            ]),
          )}
        />
        <Group
          id="topics"
          title="Topics"
          aside={<AddRecord label="Add a topic" field="Topic" glyph add={addTopic} />}
        >
          <FoundTable
            label="Topics"
            name="Topic"
            figure="Works"
            empty="No topics yet."
            rows={(topics.data ?? []).map((t) => ({
              id: t.id,
              href: topicHref(t.id),
              name: t.title,
              figure: perTopic[t.id] ?? 0,
            }))}
          />
        </Group>
        <Group
          id="authors"
          title="Authors"
          aside={<AddRecord label="Add an author" field="Author" glyph add={addAuthor} />}
        >
          <FoundTable
            label="Authors"
            name="Author"
            figure="Works"
            empty="No authors yet."
            rows={(authors.data ?? []).map((a) => ({
              id: a.id,
              href: authorHref(a.id),
              name: a.name,
              figure: perAuthor[a.id] ?? 0,
            }))}
          />
        </Group>
      </VStack>
    </>
  );
}
