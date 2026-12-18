import assert from "node:assert/strict";
import { test } from "node:test";
import {
  citedTextHref,
  libraryAddress,
  libraryDate,
  libraryLinkAction,
  libraryLinkLabel,
  workDescription,
  workMore,
  workWords,
} from "./labels.ts";

test("an address reads as a reader would type it, cut to a line", () => {
  assert.equal(libraryAddress("https://www.youtube.com/watch?v=abc"), "youtube.com/watch?v=abc");
  assert.equal(libraryAddress("https://masjidtucson.org/"), "masjidtucson.org");
  assert.equal(libraryAddress("https://a.org/a%20b"), "a.org/a b");
  assert.equal(libraryAddress(null), "");
  assert.equal(libraryAddress(`https://a.org/${"x".repeat(80)}`, 20), `a.org/${"x".repeat(13)}…`);
});

test("a link is named for its host unless an editor named it", () => {
  assert.equal(
    libraryLinkLabel({ label: "YouTube", url: "https://www.youtube.com/watch?v=1" }),
    "YouTube",
  );
  assert.equal(
    libraryLinkLabel({ label: "Original source", url: "https://www.masjidtucson.org/x" }),
    "Masjid Tucson",
  );
  assert.equal(
    libraryLinkLabel({ label: "The 1986 printing", url: "https://example.org/x" }),
    "The 1986 printing",
  );
  assert.equal(libraryLinkLabel({ label: "PDF", url: "https://example.org/x" }), "example.org");
});

const work = {
  title: "The Computer Speaks",
  description: "",
  author: "Dr. Rashad Khalifa",
  publisher: "",
  format: "book",
  published_on: "1981-01-01",
  section_title: "Books",
};

test("a work without its own description is described from its record", () => {
  assert.equal(
    workDescription(work),
    "The Computer Speaks: a book by Dr. Rashad Khalifa, 1981, in the Library's Books.",
  );
  assert.match(workDescription({ ...work, format: "article" }), /: an article by/);
});

test("a work's own description leads where it says enough", () => {
  const description = "A study of the Quran's mathematical code, from the first computer analysis.";
  assert.equal(workDescription({ ...work, description }), description);
  assert.match(workDescription({ ...work, description: "Short." }), /^The Computer Speaks: a book/);
});

test("a title too long to lead leaves the rest within the limits", () => {
  const long = workDescription({ ...work, title: "A".repeat(150) });
  assert.ok(long.startsWith("A book by Dr. Rashad Khalifa"), long);
  assert.ok(long.length >= 50 && long.length <= 160, long);
});

test("a date reads no finer than the Library knows it", () => {
  assert.equal(libraryDate("1989-05-26", "recording"), "May 26, 1989");
  assert.equal(libraryDate("1989-10-01", "newsletter"), "October 1989");
  assert.equal(libraryDate("1982-01-01", "book"), "1982");
  // An issue or a recording is dated by its month, January's included.
  assert.equal(libraryDate("1990-01-01", "newsletter"), "January 1990");
  assert.equal(libraryDate("1985-01-01", "recording"), "January 1985");
  // A post published on the first keeps its day.
  assert.equal(libraryDate("2019-03-01", "article"), "March 1, 2019");
  assert.equal(libraryDate(null), "");
});

test("a cited page of a text read here opens the page of the text that holds it", () => {
  assert.equal(citedTextHref("an-issue", 2, 40, 100), "/library/work/an-issue#page-2");
  assert.equal(citedTextHref("an-issue", 4, 100, 100), "/library/work/an-issue?text=2#page-4");
  assert.equal(citedTextHref("an-issue", 9, 250, 100), "/library/work/an-issue?text=3#page-9");
});

test("a link's button names YouTube only for a video there", () => {
  assert.equal(
    libraryLinkAction({ kind: "video", url: "https://www.youtube.com/watch?v=1" }),
    "Watch on YouTube",
  );
  assert.equal(libraryLinkAction({ kind: "video", url: "https://vimeo.com/1" }), "Watch");
  assert.equal(libraryLinkAction({ kind: "audio", url: "https://example.org/a.mp3" }), "Listen");
  assert.equal(libraryLinkAction({ kind: "page", url: "https://example.org/x" }), "Source");
});

const card = {
  title: "Quran, Hadith, and Islam",
  format: "book",
  author: "Dr. Rashad Khalifa",
  publisher: "",
  published_on: "1982-01-01",
  shelf_title: "Books",
  description: "Hadith and Sunna are examined against the Quran.",
};

test("a card says one line and its title", () => {
  assert.deepEqual(workWords(card), { line: "Dr. Rashad Khalifa", title: card.title });
  // An issue is its masthead over its issue.
  assert.deepEqual(
    workWords({
      ...card,
      format: "newsletter",
      title: "Submitters Perspective, March 1990",
      author: "International Community of Submitters",
    }),
    { line: "Submitters Perspective", title: "March 1990" },
  );
  // A credit that only repeats the shelf's name gives way to the date.
  const post = {
    ...card,
    format: "article",
    author: "Quran Talk Blog",
    publisher: "Quran Talk",
    published_on: "2019-05-19",
    shelf_title: "Quran Talk Blog",
  };
  assert.equal(workWords(post).line, "May 19, 2019");
  // A recording is its title alone, unless its shelf chose a line.
  const talk = { ...card, format: "recording", title: "Sermon, June 1987" };
  assert.deepEqual(workWords(talk), { line: "", title: talk.title });
  assert.equal(workWords({ ...talk, card_line: "author" }).line, "Dr. Rashad Khalifa");
  assert.deepEqual(workMore(talk).facts, ["Recording", "Dr. Rashad Khalifa", "January 1982"]);
  // With no credit and no date, the publisher, then the shelf, then the kind.
  const bare = { ...card, author: null, published_on: null };
  assert.equal(workWords({ ...bare, publisher: "Masjid Tucson" }).line, "Masjid Tucson");
  assert.equal(workWords(bare).line, "Books");
  assert.equal(workWords({ ...bare, shelf_title: "" }).line, "Book");
});

test("a shelf's choice sets a card's line", () => {
  assert.equal(workWords({ ...card, card_line: "date" }).line, "1982");
  assert.equal(workWords({ ...card, card_line: "kind" }).line, "Book");
  assert.deepEqual(workWords({ ...card, card_line: "none" }), { line: "", title: card.title });
  // A choice the record cannot meet falls back to what the card would say on its own.
  assert.equal(workWords({ ...card, card_line: "publisher" }).line, "Dr. Rashad Khalifa");
  // A choice other than auto keeps an issue's title whole, and says a credit even as the shelf's name.
  const issue = { ...card, format: "newsletter", title: "Submitters Perspective, March 1990" };
  assert.deepEqual(workWords({ ...issue, published_on: "1990-03-01", card_line: "date" }), {
    line: "March 1990",
    title: issue.title,
  });
  assert.equal(workWords({ ...card, author: "Books", card_line: "author" }).line, "Books");
});

test("a card's glance holds what the card leaves out", () => {
  assert.deepEqual(workMore(card), {
    facts: ["Book", "1982"],
    about: card.description,
    contents: [],
  });
  // The line is never said twice, and an issue's date is its title.
  assert.deepEqual(
    workMore({
      ...card,
      format: "newsletter",
      title: "Submitters Perspective, March 1990",
      author: "International Community of Submitters",
      published_on: "1990-03-01",
      description: "",
      contents: ["Happiness", "The Messenger"],
    }),
    {
      facts: ["Newsletter", "International Community of Submitters"],
      about: "",
      contents: ["Happiness", "The Messenger"],
    },
  );
});
