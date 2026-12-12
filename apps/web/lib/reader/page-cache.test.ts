import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { describe, test } from "node:test";
import { appLinks } from "@ws/site/app-links";
import {
  KEPT,
  keptAction,
  keptQuery,
  keptRoute,
  LIVE,
  namesKept,
  pageQuery,
  QURAN_FOLDERS,
} from "./page-cache.ts";
import { keptLayout, quranQuery } from "./params.ts";

const url = (href: string) => new URL(href, "http://reader");
const rewrite = (href: string) => {
  const action = keptAction(url(href));
  assert.equal(action?.kind, "rewrite", href);
  return action?.kind === "rewrite" ? action.path : "";
};
const keyOf = (href: string) => rewrite(href).split("/").at(-1) ?? "";

test("reader links name the same verse on the site and both apps", () => {
  assert.ok(appLinks.reader.length);
  for (const { path, chapter, verse } of appLinks.reader) {
    const address = url(path);
    const route = keptRoute(address.pathname);
    assert.deepEqual(route, { kind: "chapter", chapter }, path);
    assert.ok(route);
    const query = quranQuery(pageQuery(route, quranQuery(address.searchParams)));
    const top = query.open?.at(-1);
    assert.equal(top?.kind === "verse" ? top.verse : query.verse, verse, path);
  }
});

describe("keptRoute", () => {
  test("names the four kept pages and nothing else", () => {
    assert.deepEqual(keptRoute("/quran"), { kind: "index" });
    assert.deepEqual(keptRoute("/quran/2"), { kind: "chapter", chapter: 2 });
    assert.deepEqual(keptRoute("/quran/introduction"), { kind: "introduction" });
    assert.deepEqual(keptRoute("/quran/appendices/19"), { kind: "appendix", appendix: 19 });
    for (const path of [
      "/quran/115",
      "/quran/appendices/39",
      "/quran/god",
      "/quran/2/255",
      "/quran/search",
      "/",
    ])
      assert.equal(keptRoute(path), null, path);
  });
});

describe("QURAN_FOLDERS", () => {
  test("names every folder one segment under /quran, so the sura route answers no other", () => {
    const app = new URL("../../app/quran/", import.meta.url);
    const folders = readdirSync(app, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !/^[_[~(]/.test(e.name))
      .map((e) => e.name);
    if (existsSync(new URL("sitemap.ts", app))) folders.push("sitemap.xml");
    assert.deepEqual([...QURAN_FOLDERS].sort(), folders.sort());
  });
});

describe("keptAction", () => {
  test("leaves a bare address, and one whose query only the browser reads, as the page", () => {
    assert.equal(keptAction(url("/quran/2")), null);
    assert.equal(keptAction(url("/quran?open=chat&ask=hello")), null);
    assert.equal(keptAction(url("/quran/2?open=chat")), null);
    assert.equal(keptAction(url("/quran/2?t=english&verse=abc&_rsc=1x2y")), null);
    assert.equal(keptAction(url("/quran/search?t=french")), null);
    assert.equal(keptAction(url("/quran/figures")), null);
    assert.equal(keptAction(url("/quran/2/255")), null);
  });

  test("sends a path the sura or appendix route answers as no kept page to the live form", () => {
    for (const path of [
      "/quran/god",
      "/quran/500",
      "/quran/0002",
      "/quran/002",
      "/quran/appendices/77",
      "/quran/appendices/foo",
      "/quran/appendices/01",
    ])
      assert.equal(rewrite(path), `${path}/${LIVE}`, path);
    assert.equal(rewrite("/quran/god?t=french"), `/quran/god/${LIVE}`);
  });

  test("folds a translation, and a sura's layout, into the kept form's path", () => {
    assert.match(rewrite("/quran?t=french"), new RegExp(`^/quran/${KEPT}/[\\w-]+$`));
    assert.match(rewrite("/quran/002?t=french"), new RegExp(`^/quran/2/${KEPT}/[\\w-]+$`));
    assert.match(rewrite("/quran/2?mode=reading"), /^\/quran\/2\/~\//);
    assert.match(rewrite("/quran/2?t=turkish&words=1"), /^\/quran\/2\/~\//);
    assert.match(rewrite("/quran/introduction?t=french"), /^\/quran\/introduction\/~\//);
    assert.match(rewrite("/quran/appendices/1?t=turkish"), /^\/quran\/appendices\/1\/~\//);
  });

  test("keys one page the same however its address spells it", () => {
    const key = keyOf("/quran/2?t=french&mode=reading");
    assert.equal(keyOf("/quran/2?mode=reading&t=french&open=chat"), key);
    assert.equal(keyOf("/quran/2?t=french&mode=reading&_rsc=abc&open=root:rHm"), key);
    assert.notEqual(keyOf("/quran/2?t=french&mode=verses"), key);
  });

  test("sends anything else the server reads to the live form, never kept", () => {
    for (const href of [
      "/quran/2?verse=255",
      "/quran/2?open=verse:2:255",
      "/quran/2?t=french&also=german",
      "/quran/2?arabic=0",
      "/quran/2?mode=reading&words=1",
      "/quran/2?t=french&verse=255&mode=reading",
      "/quran?also=german",
      "/quran?mode=reading",
      "/quran/introduction?block=4",
      "/quran/appendices/1?words=1",
    ])
      assert.ok(rewrite(href).endsWith(`/${LIVE}`), href);
    assert.equal(rewrite("/quran/002?verse=255"), `/quran/2/${LIVE}`);
  });

  test("leaves a sheet the server does not read to the page itself", () => {
    assert.equal(keptAction(url("/quran/2?open=verse:3:5")), null);
    assert.equal(keptAction(url("/quran/2?open=root:rHm:2:255:3")), null);
  });

  test("sends a verse the sura lacks on without it", () => {
    assert.deepEqual(keptAction(url("/quran/1?verse=99&t=french&open=verse:2:255")), {
      kind: "redirect",
      href: "/quran/1?t=french&open=verse:2:255",
    });
  });

  test("turns away a kept form asked for by its path", () => {
    assert.ok(namesKept(`/quran/2/${KEPT}/abc`));
    assert.ok(namesKept(`/quran/${KEPT}`));
    assert.ok(namesKept(`/quran/2/${LIVE}`));
    assert.ok(namesKept("/quran/%7Elive"));
    assert.ok(namesKept("/quran/2/%7E/abc"));
    assert.ok(namesKept("/quran/2/%7e/abc"));
    assert.equal(keptAction(url(`/quran/${KEPT}/abc`))?.kind, "missing");
    assert.ok(!namesKept("/quran/2"));
  });
});

describe("keptQuery", () => {
  test("reads back the query a key was made from", () => {
    const route = { kind: "chapter", chapter: 2 } as const;
    const query = keptQuery(route, keyOf("/quran/2?t=french&mode=reading"));
    assert.equal(query?.t, "french");
    assert.equal(query?.mode, "reading");
  });

  test("refuses a key no address in the kept set makes", () => {
    const route = { kind: "chapter", chapter: 2 } as const;
    const key = (text: string) => btoa(text).replace(/=+$/, "");
    assert.equal(keptQuery(route, "not a key"), null);
    // A query in another order, or with what the server does not read, is another key for it.
    assert.equal(keptQuery(route, key("mode=reading&t=french")), null);
    assert.equal(keptQuery(route, key("t=french&junk=1")), null);
    // Outside the kept set: the live form's, never a page of its own.
    assert.equal(keptQuery(route, key("verse=255")), null);
    assert.equal(keptQuery(route, key("t=french&also=german")), null);
    assert.equal(keptQuery({ kind: "index" }, key("mode=reading")), null);
  });
});

describe("keptLayout", () => {
  test("reads the cookie's values, the old Words mode as Verses with its words", () => {
    assert.deepEqual(keptLayout("reading"), { mode: "reading", words: false });
    assert.deepEqual(keptLayout("verses"), { mode: "verses", words: false });
    assert.deepEqual(keptLayout("words"), { mode: "verses", words: true });
    assert.equal(keptLayout(undefined), undefined);
    assert.equal(keptLayout("pages"), undefined);
  });
});
