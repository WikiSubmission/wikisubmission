import "server-only";

import { libraryCounts, libraryShelves } from "@ws/db";
import { authClient } from "../../../../../lib/auth/server";
import { readAll } from "../../../../../lib/read-all";
import { AddRecord } from "../../../_frame/add-record";
import { FoundTable } from "../../../_frame/found-table";
import { addAuthor } from "../actions/authors";
import { addSection, addSeries } from "../actions/shelves";
import { addTopic } from "../actions/topics";
import { authorHref, topicHref } from "../links";
import { Directory } from "./directory";
import { SortedShelves } from "./sorted-shelves";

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
    readAll((from, to) =>
      db.from("library_topics").select("id,code,title").order("title").order("id").range(from, to),
    ),
    readAll((from, to) =>
      db
        .from("library_work_authors")
        .select("author_id")
        .order("work_id")
        .order("author_id")
        .range(from, to),
    ),
    readAll((from, to) =>
      db.from("library_authors").select("id,code,name").order("name").order("id").range(from, to),
    ),
  ]);

  const perTopic: Record<string, number> = {};
  for (const f of filed) perTopic[f.topic_id] = (perTopic[f.topic_id] ?? 0) + 1;
  const perAuthor: Record<string, number> = {};
  for (const c of credited) perAuthor[c.author_id] = (perAuthor[c.author_id] ?? 0) + 1;
  return (
    <Directory
      lists={{
        sections: {
          total: sections.length,
          add: (
            <AddRecord
              label="Add section"
              field="Section"
              placeholder="Archives"
              primary
              add={addSection}
            />
          ),
          body: (
            <SortedShelves
              sections={sections}
              counts={counts}
              actions={Object.fromEntries(
                sections.map((s) => [
                  s.id,
                  <AddRecord
                    key={s.id}
                    label="Add series"
                    field="Series"
                    glyph
                    add={addSeries.bind(null, s.id)}
                  />,
                ]),
              )}
            />
          ),
        },
        topics: {
          total: topics.length,
          add: <AddRecord key="topics" label="Add topic" field="Topic" primary add={addTopic} />,
          body: (
            <FoundTable
              key="topics"
              label="Topics"
              name="Topic"
              figure="Works"
              empty="No topics yet."
              rows={topics.map((t) => ({
                id: t.id,
                href: topicHref(t),
                name: t.title,
                figure: perTopic[t.id] ?? 0,
              }))}
            />
          ),
        },
        authors: {
          total: authors.length,
          add: (
            <AddRecord key="authors" label="Add author" field="Author" primary add={addAuthor} />
          ),
          body: (
            <FoundTable
              key="authors"
              label="Authors"
              name="Author"
              figure="Works"
              empty="No authors yet."
              rows={authors.map((a) => ({
                id: a.id,
                href: authorHref(a),
                name: a.name,
                figure: perAuthor[a.id] ?? 0,
              }))}
            />
          ),
        },
      }}
    />
  );
}
