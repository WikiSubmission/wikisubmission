import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { chatSubject, shownQuestions, splitAbout } from "./chat-subject.ts";
import { aboutSuraQuestion, aboutVerseQuestion } from "./verse-question.ts";

describe("a question sent with its subject ahead of it", () => {
  test("splits back into the subject and the question as typed", () => {
    assert.deepEqual(splitAbout(aboutVerseQuestion("79:18", "What does this mean?")), {
      subject: { kind: "verse", key: "79:18" },
      question: "What does this mean?",
    });
    assert.deepEqual(splitAbout(aboutSuraQuestion(98, "What is it about?")), {
      subject: { kind: "sura", n: 98 },
      question: "What is it about?",
    });
  });

  test("a question sent as typed has no subject to split", () => {
    assert.equal(splitAbout("What are the main themes of sura 98?"), null);
    assert.equal(splitAbout("About sura 200: What?"), null);
    assert.equal(splitAbout("Tell me about verse 2:255"), null);
  });
});

describe("the questions as the chat shows them", () => {
  const sura = chatSubject({ sura: 98, suraTitle: "The Proof" });

  test("the first question carries the conversation's subject, the rest none", () => {
    const shown = shownQuestions(
      [
        { id: "a", role: "user", text: "What are the main themes of sura 98?" },
        { id: "b", role: "assistant", text: "..." },
        { id: "c", role: "user", text: "And its context?" },
      ],
      sura,
    );
    assert.deepEqual(shown.get("a"), {
      text: "What are the main themes of sura 98?",
      subject: { kind: "sura", n: 98, title: "The Proof" },
    });
    assert.deepEqual(shown.get("c"), { text: "And its context?", subject: null });
    assert.equal(shown.has("b"), false);
  });

  test("a saved question's lead is found again, with the sura's name where it is known", () => {
    const text = aboutSuraQuestion(98, "Summarize it.");
    assert.deepEqual(shownQuestions([{ id: "a", role: "user", text }], sura).get("a"), {
      text: "Summarize it.",
      subject: { kind: "sura", n: 98, title: "The Proof" },
    });
    assert.deepEqual(shownQuestions([{ id: "a", role: "user", text }], null).get("a"), {
      text: "Summarize it.",
      subject: { kind: "sura", n: 98 },
    });
  });

  test("a chat about everything attaches nothing", () => {
    assert.equal(chatSubject({}), null);
    assert.deepEqual(chatSubject({ workTitle: "Quran, Hadith, and Islam" }), {
      kind: "work",
      title: "Quran, Hadith, and Islam",
    });
  });
});
