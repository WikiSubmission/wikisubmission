import assert from "node:assert/strict";
import { describe as group, test } from "node:test";
import { site, socials } from "./index.ts";
import { absolute, breadcrumbJsonLd, describe, organizationJsonLd, webSiteJsonLd } from "./meta.ts";

group("describe", () => {
  test("short text comes back cleaned and whole", () => {
    assert.equal(describe("  A. L. M.  ", 155), "A. L. M.");
    assert.equal(describe("In the name\n\nof God", 155), "In the name of God");
  });

  test("the Arabic pause marks go", () => {
    assert.equal(describe("اللهۖ أكبر", 155), "الله أكبر");
  });

  test("a long text ends at the last sentence that fits", () => {
    const text = `${"word ".repeat(15).trim()}. ${"more ".repeat(40)}`;
    const out = describe(text, 120);
    assert.ok(out.endsWith("word."), out);
    assert.ok(out.length <= 120);
  });

  test("with no sentence in reach it ends on a whole word and an ellipsis", () => {
    const out = describe(`This book is 2:255 and ${"long ".repeat(60)}`, 50);
    assert.ok(out.length <= 50, out);
    assert.ok(out.endsWith("long…"), out);
  });

  test("a cut never leaves a citation open", () => {
    const text = `Some enemies will fabricate lies against the Prophet (6:112, 25:31) and more words here`;
    const out = describe(text, 64);
    assert.equal(out, "Some enemies will fabricate lies against the Prophet…");
  });

  test("a sentence may end inside a closing quote or bracket", () => {
    const text = `[2:14] ${"word ".repeat(14)}they say, "We were only mocking." [2:15] GOD mocks them, and leads them on in their transgressions, blundering.`;
    assert.equal(
      describe(text, 120),
      `[2:14] ${"word ".repeat(14)}they say, "We were only mocking."`,
    );
  });

  test("a cut never ends on a verse key or a few words after one", () => {
    const text = `[3:3] He sent down to you this scripture, truthfully, confirming all previous scriptures, and He sent down the Torah and the Gospel [3:4] before that, to guide the people`;
    const out = describe(text, text.indexOf(" guide"));
    assert.equal(
      out,
      "[3:3] He sent down to you this scripture, truthfully, confirming all previous scriptures, and He sent down the Torah and the Gospel…",
    );
    const ended = describe(
      `[10:7] ${"word ".repeat(18)}proofs. [10:8] These have incurred Hell as their abode`,
      125,
    );
    assert.ok(!/\[10:8\]/.test(ended), ended);
  });

  test("a cut never splits a verse key", () => {
    const text = `${"a ".repeat(23)}see 2:255 and more words after that go on`;
    for (let max = 40; max < 70; max++) {
      const out = describe(text, max).replace(/…$/, "");
      assert.ok(!/\b2:2?5?$/.test(out) || out.endsWith("2:255"), `${max}: ${out}`);
    }
  });
});

group("identity", () => {
  test("the tagline fits a title and the summary fits a description", () => {
    assert.ok(site.tagline.length < 60, site.tagline);
    assert.ok(site.summary.length >= 120 && site.summary.length <= 155, `${site.summary.length}`);
    assert.notEqual(site.summary, site.mission);
    // The description says something the title has not already said, its joining words aside.
    const joins = new Set(["and", "or", "the", "of", "for"]);
    for (const word of site.tagline.toLowerCase().match(/\w+/g) ?? [])
      if (!joins.has(word))
        assert.ok(!site.summary.toLowerCase().includes(word), `the summary repeats "${word}"`);
  });

  test("the logo and the X handle are where a scraper expects them", () => {
    assert.match(site.logo, /^\/.+\.png$/);
    assert.match(site.handles.x, /^@\w+$/);
    const x = socials.find((s) => s.id === "x");
    assert.equal(x?.href, `https://x.com/${site.handles.x.slice(1)}`);
  });
});

group("structured data", () => {
  test("the organization names the nonprofit, its logo and its profiles", () => {
    const org = organizationJsonLd();
    assert.equal(org.name, site.name);
    assert.equal(org.taxID, site.legal.ein);
    assert.equal(org.logo.url, `${site.url}/logo.png`);
    assert.deepEqual(
      org.sameAs,
      socials.map((s) => s.href),
    );
    assert.equal(org.nonprofitStatus, "https://schema.org/Nonprofit501c3");
  });

  test("the website points at its publisher and a search that takes the term", () => {
    const web = webSiteJsonLd();
    assert.equal(web.publisher["@id"], organizationJsonLd()["@id"]);
    assert.ok(web.potentialAction.target.urlTemplate.includes("{search_term_string}"));
  });

  test("breadcrumbs count from one with absolute items", () => {
    const list = breadcrumbJsonLd([
      ["Quran", "/quran"],
      ["Sura 2", "/quran/2"],
    ]);
    assert.deepEqual(
      list.itemListElement.map((i) => [i.position, i.item]),
      [
        [1, `${site.url}/quran`],
        [2, `${site.url}/quran/2`],
      ],
    );
  });

  test("absolute joins onto the public origin", () => {
    assert.equal(absolute("/quran/2"), `${site.url}/quran/2`);
  });
});
