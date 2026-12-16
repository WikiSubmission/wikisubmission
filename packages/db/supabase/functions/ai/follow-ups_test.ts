// Reading the quick model's reply into the questions a chat offers after an answer.
import { assertEquals } from "@std/assert";
import { readFollowUps, withoutNotes } from "./follow-ups.ts";

Deno.test("questions come one a line, numbering, bullets and quotes taken off", () => {
  assertEquals(
    readFollowUps('1. Why is 19 the count?\n- "What does 74:30 say?"\n• Who is the messenger?'),
    ["Why is 19 the count?", "What does 74:30 say?", "Who is the messenger?"],
  );
});

Deno.test("a line that is not a question, runs long or carries a dash is dropped", () => {
  const long = `Why ${"very ".repeat(30)}long?`;
  assertEquals(
    readFollowUps(
      `Here are some questions:\n${long}\nWhat is the Sabbath \u2014 and why?\nHow is it kept?`,
    ),
    ["How is it kept?"],
  );
});

Deno.test("none twice, three at most", () => {
  assertEquals(readFollowUps("A?\na?\nB?\nC?\nD?"), ["A?", "B?", "C?"]);
});

Deno.test("an empty reply offers none", () => {
  assertEquals(readFollowUps(""), []);
});

Deno.test("a question about a footnote is dropped unless the reader asked about one", () => {
  const reply =
    "What does footnote 1 say about compensation for murder?\nWhat do the footnotes say about Moses?\nHow does 5:8 link justice with righteousness?";
  assertEquals(readFollowUps(reply), ["How does 5:8 link justice with righteousness?"]);
  assertEquals(readFollowUps(reply, "What does the footnote to 2:178 say?").length, 3);
});

Deno.test("an answer is read without its sources' numbers", () => {
  assertEquals(
    withoutNotes("the murderer be executed\u00B9. It is so\u00B2 \u00B9\u2070, as 2:178 says."),
    "the murderer be executed. It is so, as 2:178 says.",
  );
});
