import assert from "node:assert/strict";
import { test } from "node:test";
import * as communities from "../../app/dashboard/contributor/communities/links.ts";
import * as library from "../../app/dashboard/contributor/library/links.ts";
import * as music from "../../app/dashboard/contributor/music/links.ts";
import * as studio from "../../app/dashboard/contributor/studio/links.ts";
import * as ai from "../../app/dashboard/developer/ai/links.ts";
import * as notices from "../../app/dashboard/developer/notices/links.ts";
import * as news from "../../app/dashboard/developer/whats-new/links.ts";
import * as requests from "../../app/dashboard/organization/requests/links.ts";
import { namedById } from "./addresses.ts";
import { type Coded, justMade } from "./coded.ts";

const ID = "0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b";
const LINKS: Array<[string, (record: Coded) => string]> = [
  ["music_tracks", music.trackPage],
  ["music_sounds", music.soundPage],
  ["music_sounds", music.trackIn],
  ["music_artists", music.artistPage],
  ["music_genres", music.genrePage],
  ["library_works", library.workHref],
  ["library_works", (w) => library.textHref(w, 2)],
  ["library_works", (w) => library.partHref(w, 3)],
  ["library_shelves", library.shelfHref],
  ["library_topics", library.topicHref],
  ["library_authors", library.authorHref],
  ["ai_positions", library.positionHref],
  ["studio_assets", studio.filePage],
  ["studio_albums", (c) => studio.collectionPage(c)],
  ["contacts", (c) => communities.contactHref("la", c)],
  ["contacts", (c) => communities.onlineContactHref("group", c)],
  ["community_meetups", (m) => communities.meetupHref("la", m)],
  ["locations", (l) => communities.locationHref("la", l)],
  ["notices", notices.noticeHref],
  ["notices", notices.editNoticeHref],
  ["whats_new_editions", news.editionHref],
  ["ai_runs", ai.runHref],
  ["ai_documents", (d) => ai.documentHref("quran", d)],
  ["suggestions", requests.suggestionHref],
];

test("an id in a record's address leads to the same address with its code", () => {
  for (const [table, link] of LINKS) {
    const named = namedById(link(justMade(ID)));
    assert.equal(named?.table, table, link(justMade(ID)));
    assert.equal(named?.id, ID);
    assert.equal(named?.at("M4X7QT"), link({ code: "M4X7QT" }));
  }
});

test("a code, a member's id and an address outside the dashboard are left as they are", () => {
  assert.equal(namedById(library.workHref({ code: "M4X7QT" })), null);
  assert.equal(namedById(`/dashboard/organization/members/${ID}`), null);
  assert.equal(namedById(`/library/file/${ID}/a.pdf`), null);
});
