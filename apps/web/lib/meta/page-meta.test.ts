import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { site } from "@ws/site";
import { metadataBase } from "./base.ts";
import { type CardSpec, cardPath, parseCard } from "./card-spec.ts";
import { KINDS } from "./kinds.ts";
import { jsonLdText, type PageMeta, pageGraph, pageMeta } from "./page-meta.ts";

const page: PageMeta = {
  kind: "scripture-chapter",
  title: "Sura 2: The Heifer (Al-Baqarah)",
  description:
    "Sura 2, The Heifer (Al-Baqarah), 286 verses. A. L. M. This scripture is infallible; a beacon for the righteous.",
  path: "/quran/2",
  image: { kind: "chapter", n: 2 },
  breadcrumbs: [
    ["Quran", "/quran"],
    ["Sura 2", "/quran/2"],
  ],
};

const read = (path: string) => parseCard(new URL(path, site.url).searchParams);

describe("card addresses", () => {
  test("every spec reads back from its own address", () => {
    const specs: CardSpec[] = [
      { kind: "default" },
      { kind: "chapter", n: 114 },
      { kind: "chapter", n: 2, t: "turkish" },
      { kind: "verse", c: 2, v: 255 },
      { kind: "verse", c: 1, v: 1, t: "russian" },
      { kind: "document", appendix: null },
      { kind: "document", appendix: 19 },
      { kind: "track", slug: "ever-living-lord-of-all" },
      { kind: "artist", slug: "jini" },
      { kind: "page", p: "music" },
      { kind: "page", p: "prayer-times" },
      { kind: "topic", slug: "fasting" },
      { kind: "work", slug: "the-computer-speaks" },
      { kind: "community", id: "denver" },
      { kind: "vicinity", id: "greater-toronto" },
      { kind: "studio-shelf", shelf: "graphic" },
      { kind: "studio-shelf", shelf: "recent" },
      { kind: "studio-file", id: "01a2a605-bf2c-7830-9e41-9f277641c78a" },
      { kind: "studio-collection", id: "01a2a605-bdb9-7dca-b6a9-2729f215b875" },
      { kind: "studio-file", id: "01a2a605-bf2c-7830-9e41-9f277641c78a", at: "0a1b2c3d" },
    ];
    for (const spec of specs) assert.deepEqual(read(cardPath(spec)), spec, cardPath(spec));
  });

  test("English is the bare address, so one card has one address", () => {
    assert.equal(
      cardPath({ kind: "chapter", n: 2, t: "english" }),
      cardPath({ kind: "chapter", n: 2 }),
    );
  });

  test("a language the card cannot draw falls back to the English card", () => {
    assert.equal(
      cardPath({ kind: "verse", c: 1, v: 1, t: "persian" }),
      cardPath({ kind: "verse", c: 1, v: 1 }),
    );
    assert.equal(read("/og?k=chapter&n=2&t=urdu"), null);
  });

  test("anything outside the vocabulary is refused", () => {
    for (const path of [
      "/og",
      "/og?k=text&title=anything",
      "/og?k=chapter&n=0",
      "/og?k=chapter&n=115",
      "/og?k=chapter&n=02",
      "/og?k=chapter&n=2&t=klingon",
      "/og?k=chapter&n=2&t=english",
      "/og?k=verse&c=2",
      "/og?k=verse&c=2&v=287",
      "/og?k=verse&c=2&v=1e2",
      "/og?k=document&a=-1",
      "/og?k=document",
      "/og?k=track",
      "/og?k=track&s=Not%20A%20Slug",
      "/og?k=page",
      "/og?k=page&p=anything",
      "/og?k=page&p=constructor",
      "/og?k=work&s=Not%20A%20Slug",
      "/og?k=community&s=Denver",
      "/og?k=vicinity&s=toronto",
      "/og?k=studio-shelf&s=nope",
      "/og?k=studio-file&s=nope",
      "/og?k=studio-file&s=01a2a605-bf2c-7830-9e41-9f277641c78a&at=nope",
      "/og?k=studio-collection",
      "/og?k=artist&s=../etc",
    ])
      assert.equal(read(path), null, path);
  });
});

describe("pageMeta", () => {
  test("a page gets its canonical, its cards and its image", () => {
    const meta = pageMeta(page);
    assert.equal(meta.title, page.title);
    assert.deepEqual(meta.alternates, { canonical: "/quran/2" });
    const og = meta.openGraph as Record<string, unknown>;
    assert.equal(og.type, "article");
    assert.equal(og.siteName, site.name);
    assert.equal(og.locale, "en_US");
    const [image] = og.images as Array<Record<string, unknown>>;
    assert.equal(image?.url, cardPath({ kind: "chapter", n: 2 }));
    assert.equal(image?.width, 1200);
    assert.equal(image?.height, 630);
    const twitter = meta.twitter as Record<string, unknown>;
    assert.equal(twitter.card, "summary_large_image");
    assert.equal(twitter.site, site.handles.x);
    assert.equal(meta.robots, undefined);
  });

  test("a translated page names its locale", () => {
    const og = pageMeta({ ...page, lang: "tr" }).openGraph as Record<string, unknown>;
    assert.equal(og.locale, "tr_TR");
  });

  test("a private page is kept out of the index", () => {
    assert.deepEqual(pageMeta({ ...page, index: false }).robots, { index: false, follow: false });
  });

  test("the home page's title stands without the template", () => {
    assert.deepEqual(pageMeta({ ...page, kind: "site", absoluteTitle: true }).title, {
      absolute: page.title,
    });
  });

  test("a description too short or too long fails", () => {
    assert.throws(() => pageMeta({ ...page, description: "Too short." }), /between 50 and 160/);
    assert.throws(
      () => pageMeta({ ...page, description: "word ".repeat(40) }),
      /between 50 and 160/,
    );
  });
});

describe("pageGraph", () => {
  test("a sura is a chapter of the book, with its breadcrumbs", () => {
    const graph = pageGraph(page)["@graph"] as Array<Record<string, unknown>>;
    assert.deepEqual(
      graph.map((n) => n["@type"]),
      ["Chapter", "BreadcrumbList"],
    );
    const book = graph[0]?.isPartOf as Record<string, unknown> | undefined;
    assert.equal(book?.["@type"], "Book");
  });

  test("the home page carries the site, the organization and itself, with its card", () => {
    const { title, description } = page;
    const graph = pageGraph({ kind: "site", title, description, path: "/" })["@graph"] as Array<
      Record<string, unknown>
    >;
    assert.deepEqual(
      graph.map((n) => n["@type"]),
      ["WebSite", "Organization", "WebPage"],
    );
    const picture = graph[2]?.primaryImageOfPage as Record<string, unknown> | undefined;
    assert.match(String(picture?.url), /\/og\?k=default/);
  });

  test("each node takes its kind's schema type", () => {
    for (const kind of [
      "page",
      "scripture-chapter",
      "scripture-verse",
      "document",
      "track",
      "artist",
    ] as const) {
      const [node] = pageGraph({ ...page, kind })["@graph"] as Array<Record<string, unknown>>;
      assert.equal(node?.["@type"], KINDS[kind].schema, kind);
    }
  });

  test("a track says it is one: its artists, length, genre and recording, to search and to players", () => {
    const track: PageMeta = {
      ...page,
      kind: "track",
      title: "Ever Living Lord of All by Jini",
      published: "2024-05-01",
      breadcrumbs: [
        ["Music", "/music"],
        ["Jini", "/music/artist/jini"],
      ],
      music: {
        name: "Ever Living Lord of All",
        by: [{ name: "Jini", path: "/music/artist/jini" }],
        duration: 147,
        genre: "Nasheed",
        audio: { url: "https://example.org/a.m4a", type: "audio/mp4" },
      },
    };
    const [node, crumbs] = pageGraph(track)["@graph"] as Array<Record<string, unknown>>;
    assert.equal(node?.name, "Ever Living Lord of All");
    assert.equal(node?.duration, "PT2M27S");
    assert.equal(node?.genre, "Nasheed");
    assert.equal(node?.datePublished, "2024-05-01");
    assert.deepEqual(node?.byArtist, [
      {
        "@type": "MusicGroup",
        name: "Jini",
        url: new URL("/music/artist/jini", site.url).toString(),
      },
    ]);
    assert.equal((node?.audio as Record<string, unknown>)?.contentUrl, "https://example.org/a.m4a");
    assert.equal(crumbs?.["@type"], "BreadcrumbList");
    const og = pageMeta(track).openGraph as Record<string, unknown>;
    assert.equal(og.type, "music.song");
    assert.equal(og.duration, 147);
    assert.deepEqual(og.audio, [{ url: "https://example.org/a.m4a", type: "audio/mp4" }]);
    assert.equal(og.videos, undefined);
    const video = "https://example.org/a.mp4";
    const shared = pageMeta({ ...track, music: { ...track.music, name: "Ever", video } })
      .openGraph as Record<string, unknown>;
    assert.deepEqual(shared.videos, [
      { url: video, secureUrl: video, type: "video/mp4", width: 1200, height: 630 },
    ]);
  });

  test("an artist lists their tracks", () => {
    const [node] = pageGraph({
      ...page,
      kind: "artist",
      music: {
        name: "Jini",
        tracks: [{ name: "Ever Living Lord of All", path: "/music/track/e" }],
      },
    })["@graph"] as Array<Record<string, unknown>>;
    assert.equal(node?.name, "Jini");
    assert.equal((node?.track as Array<Record<string, unknown>>)?.[0]?.["@type"], "MusicRecording");
  });

  test("a page's date of change reaches its node", () => {
    const [node] = pageGraph({ ...page, kind: "page", modified: "2026-10-02" })["@graph"] as Array<
      Record<string, unknown>
    >;
    assert.equal(node?.dateModified, "2026-10-02");
  });

  test("a community's page carries its place on the map and its gathering on a weekly schedule", () => {
    const meta: PageMeta = {
      ...page,
      kind: "page",
      title: "Tucson community",
      path: "/communities/tucson",
      community: {
        place: {
          name: "Tucson",
          locality: "Tucson",
          region: "Arizona",
          country: "US",
          latitude: 32.22,
          longitude: -110.97,
        },
        gatherings: [
          {
            name: "Friday prayer",
            day: "Friday",
            starts: "13:00:00",
            ends: "15:00:00",
            zone: "America/Phoenix",
            next: "2026-10-30T13:00:00-07:00",
            location: {
              name: "Masjid Tucson",
              address: "739 E 6th St, Tucson, AZ 85719",
              latitude: 32.2268,
              longitude: -110.9606,
            },
          },
        ],
      },
    };
    const url = new URL("/communities/tucson", site.url).toString();
    const graph = pageGraph(meta)["@graph"] as Array<Record<string, unknown>>;
    assert.deepEqual(
      graph.map((n) => n["@type"]),
      ["WebPage", "Place", "Event", "BreadcrumbList"],
    );
    const [node, place, event] = graph;
    assert.deepEqual(node?.about, { "@id": `${url}#place` });
    assert.deepEqual(place, {
      "@type": "Place",
      "@id": `${url}#place`,
      name: "Tucson",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Tucson",
        addressRegion: "Arizona",
        addressCountry: "US",
      },
      geo: { "@type": "GeoCoordinates", latitude: 32.22, longitude: -110.97 },
    });
    assert.equal(event?.name, "Friday prayer, Tucson");
    assert.equal(event?.url, url);
    assert.equal(event?.startDate, "2026-10-30T13:00:00-07:00");
    assert.equal(event?.eventAttendanceMode, "https://schema.org/OfflineEventAttendanceMode");
    assert.deepEqual(event?.eventSchedule, {
      "@type": "Schedule",
      repeatFrequency: "P1W",
      byDay: "https://schema.org/Friday",
      startTime: "13:00:00",
      endTime: "15:00:00",
      scheduleTimezone: "America/Phoenix",
    });
    assert.deepEqual(event?.location, {
      "@type": "Place",
      name: "Masjid Tucson",
      address: "739 E 6th St, Tucson, AZ 85719",
      geo: { "@type": "GeoCoordinates", latitude: 32.2268, longitude: -110.9606 },
    });
  });

  test("a community with no gathering, no zone or no coordinates says only what it knows", () => {
    const graph = pageGraph({
      ...page,
      kind: "page",
      path: "/communities/dubai",
      community: {
        place: { name: "Dubai", latitude: null, longitude: null },
        gatherings: [{ name: "Friday prayer", day: "Friday", starts: "13:00:00" }],
      },
    })["@graph"] as Array<Record<string, unknown>>;
    const [, place, event] = graph;
    assert.deepEqual(place, {
      "@type": "Place",
      "@id": `${new URL("/communities/dubai", site.url).toString()}#place`,
      name: "Dubai",
    });
    assert.equal("startDate" in (event ?? {}), false);
    assert.deepEqual(event?.location, place);
    assert.deepEqual(event?.eventSchedule, {
      "@type": "Schedule",
      repeatFrequency: "P1W",
      byDay: "https://schema.org/Friday",
      startTime: "13:00:00",
    });
  });

  test("a gathering repeats every other week or monthly, and a single date has no schedule", () => {
    const at = (
      g: NonNullable<NonNullable<PageMeta["community"]>["gatherings"]>[number],
    ): Record<string, unknown> | undefined => {
      const graph = pageGraph({
        ...page,
        kind: "page",
        path: "/communities/tucson",
        community: { place: { name: "Tucson", latitude: null, longitude: null }, gatherings: [g] },
      })["@graph"] as Array<Record<string, unknown>>;
      return graph[2];
    };
    const base = { name: "Study circle", day: "Tuesday", starts: "18:00:00" };
    assert.deepEqual(at({ ...base, repeat: "fortnightly" })?.eventSchedule, {
      "@type": "Schedule",
      repeatFrequency: "P2W",
      byDay: "https://schema.org/Tuesday",
      startTime: "18:00:00",
    });
    assert.deepEqual(at({ ...base, repeat: "monthly", nth: 1 })?.eventSchedule, {
      "@type": "Schedule",
      repeatFrequency: "P1M",
      byDay: "https://schema.org/Tuesday",
      byMonthWeek: 1,
      startTime: "18:00:00",
    });
    assert.equal("eventSchedule" in (at({ ...base, repeat: "monthly", nth: -1 }) ?? {}), false);
    const once = at({
      ...base,
      repeat: "once",
      next: "2026-12-05T18:00:00-07:00",
      nextEnds: "2026-12-05T20:00:00-07:00",
    });
    assert.equal("eventSchedule" in (once ?? {}), false);
    assert.equal(once?.startDate, "2026-12-05T18:00:00-07:00");
    assert.equal(once?.endDate, "2026-12-05T20:00:00-07:00");
  });

  test("the script text cannot close its tag, and reads back as the graph", () => {
    const meta = { ...page, title: "</script><script>alert(1)</script>" };
    const text = jsonLdText(meta);
    assert.equal(text.includes("<"), false);
    assert.deepEqual(JSON.parse(text), pageGraph(meta));
  });
});

describe("metadataBase", () => {
  test("is the site's settled origin", () => {
    assert.equal(metadataBase().origin, new URL(site.url).origin);
  });
});
