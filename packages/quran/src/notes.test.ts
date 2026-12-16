import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { type NoteSegment, noteReferences } from "./notes.ts";

const links = (text: string, chapter = 2) =>
  noteReferences(text, chapter)
    .filter((s): s is Exclude<NoteSegment, { kind: "text" }> => s.kind !== "text")
    .map((s) =>
      s.kind === "verse"
        ? `${s.chapter}:${s.verse}=${s.text}`
        : s.kind === "appendix"
          ? `A${s.number}=${s.text}`
          : `I=${s.text}`,
    );

describe("noteReferences", () => {
  test("appendices in every way the notes name them", () => {
    assert.deepEqual(links("This 19-based miracle is detailed in Appendix 1."), ["A1=1"]);
    assert.deepEqual(links("See Footnote 2:1 and Appendix One."), ["2:1=2:1", "A1=One"]);
    assert.deepEqual(links("a great miracle (App. 1)."), ["A1=1"]);
    assert.deepEqual(links("(see Appendices 1, 2, 24, and 26)."), [
      "A1=1",
      "A2=2",
      "A24=24",
      "A26=26",
    ]);
    assert.deepEqual(links("See the details in Appendices 24 & 29."), ["A24=24", "A29=29"]);
    assert.deepEqual(links("Appendices 1, 2, & 26 for the detailed proofs"), [
      "A1=1",
      "A2=2",
      "A26=26",
    ]);
    assert.deepEqual(links("Appendix 39 does not exist"), []);
  });

  test("the introduction, however it is capitalized", () => {
    assert.deepEqual(links("(see the Introduction and Appendix 7)."), ["I=Introduction", "A7=7"]);
    assert.deepEqual(links("(see the INTRODUCTION)."), ["I=INTRODUCTION"]);
    assert.deepEqual(links("See Introduction & Appendix 7."), ["I=Introduction", "A7=7"]);
  });

  test("verse keys, ranges, and lists that go on in one sura", () => {
    assert.deepEqual(links("(see 22:78 and Appendix 9)."), ["22:78=22:78", "A9=9"]);
    assert.deepEqual(links("We learn from 3:54-55 that"), ["3:54=3:54-55"]);
    assert.deepEqual(links("was used (20:12- 14). See"), ["20:12=20:12- 14"]);
    assert.deepEqual(links("idol worship (6:121,148, 150; 7:32)."), [
      "6:121=6:121",
      "6:148=148",
      "6:150=150",
      "7:32=7:32",
    ]);
    assert.deepEqual(links("See 15:6, 9; 16:44; 21:2."), [
      "15:6=15:6",
      "15:9=9",
      "16:44=16:44",
      "21:2=21:2",
    ]);
    assert.deepEqual(links('messengers" (2:136, 3:84, 4:150).'), [
      "2:136=2:136",
      "3:84=3:84",
      "4:150=4:150",
    ]);
    assert.deepEqual(links("All five prayers are found in 2:238, 11:114, 17:78, & 24:58."), [
      "2:238=2:238",
      "11:114=11:114",
      "17:78=17:78",
      "24:58=24:58",
    ]);
    assert.deepEqual(links("from 9:33 to 61:9 (39"), ["9:33=9:33", "61:9=61:9"]);
    assert.deepEqual(links("not severed (see Footnote 5:38)."), ["5:38=5:38"]);
    assert.deepEqual(links('2:51: "when we summoned Moses"'), ["2:51=2:51"]);
    assert.deepEqual(links("It runs 1:02:33 in all."), []);
  });

  test("a verse that a sura does not have is left as text", () => {
    assert.deepEqual(links("see 2:300 and 115:1 and 3:0"), []);
    // Sura 9 ends at 127: the two false verses a note argues about are not in the book to open.
    assert.deepEqual(links("verses 9:128-129 were added"), []);
    assert.deepEqual(links("a range backwards 2:30-20"), []);
  });

  test("the Bible's verses are its own", () => {
    assert.deepEqual(links("the Old Testament (Isaiah 65:17 & 66:22) and the New"), []);
    assert.deepEqual(links("the Bible (Malachi 3:1) and the Quran (3:81) prophesy"), ["3:81=3:81"]);
    assert.deepEqual(links("as in John 14:16, and 61:6"), []);
  });

  test("a verse named by its number alone is the note's own sura", () => {
    assert.deepEqual(links("are spelled out in Verse 7.", 2), ["2:7=7"]);
    assert.deepEqual(links("Verse 146 informs us", 6), ["6:146=146"]);
    assert.deepEqual(links("followed by verses 27, 28, 29, and 30, the", 25), [
      "25:27=27",
      "25:28=28",
      "25:29=29",
      "25:30=30",
    ]);
    assert.deepEqual(links("If the two false verses 128 & 129 are included", 9), []);
    assert.deepEqual(links('is pointed out in Verse 2: "This scripture', 2), ["2:2=2"]);
    assert.deepEqual(links("Verse 3:81 defines the duties", 17), ["3:81=3:81"]);
    assert.deepEqual(links("Verse 400 is not in it", 2), []);
  });

  test("the runs of text between the references are kept whole and in order", () => {
    const segs = noteReferences("See 22:78 and Appendix 9 for details.", 16);
    assert.deepEqual(
      segs.map((s) => s.text),
      ["See ", "22:78", " and Appendix ", "9", " for details."],
    );
    assert.deepEqual(noteReferences("Nothing here.", 2), [{ kind: "text", text: "Nothing here." }]);
  });
});
