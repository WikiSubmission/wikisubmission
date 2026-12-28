import assert from "node:assert/strict";
import test from "node:test";
import { TRANSLATIONS } from "@ws/quran";
import {
  type Beard,
  beards,
  faces,
  firstPortrait,
  hairs,
  inscription,
  NAME_LENGTH,
  type Paper,
  type Portrait,
  papers,
  portraitPath,
  savedPortrait,
  skins,
  type Voice,
  voiced,
  WORDS,
} from "./portrait.ts";

test("a portrait starts with the language in its own script, and takes any words or none", () => {
  assert.equal(inscription("persian"), "فارسی");
  assert.equal(inscription("arabic"), "العربية");
  assert.equal(inscription(""), "");
  for (const [id, t] of Object.entries(TRANSLATIONS)) assert.equal(inscription(id), t.native);
  assert.equal(firstPortrait("female", "persian").words, "فارسی");
});

test("each choice has its own reusable file and leaves photos alone", () => {
  const paths = new Set<string>();
  const keep = (portrait: Portrait) => {
    const path = portraitPath("english-check", portrait);
    assert.match(path, /^english-check\/[\w-]+\.jpg$/, "a name Storage takes");
    assert.deepEqual(savedPortrait(path), portrait);
    assert.ok(!paths.has(path), path);
    paths.add(path);
  };
  for (const voice of Object.keys(hairs) as Voice[])
    for (const hair of hairs[voice])
      for (const beard of voice === "male" ? (Object.keys(beards) as Beard[]) : (["None"] as const))
        for (const glasses of [false, true])
          for (const face of Object.keys(faces) as Portrait["face"][])
            for (const skin of Object.keys(skins) as Portrait["skin"][])
              keep({
                voice,
                hair,
                beard,
                glasses,
                face,
                skin,
                paper: "Clay",
                words: "",
                second: "",
              });
  // Words in any script, with spaces and marks, come back as written.
  for (const paper of Object.keys(papers) as Paper[])
    for (const words of ["English", "فارسی", "Sura by sura", "தமிழ் - 1/2?", "x".repeat(WORDS)])
      keep({ ...firstPortrait("male", "english"), paper, words });
  for (const path of [
    "english-check/photo.jpg",
    "",
    "x/portrait-v1-male-Bun-None-bare-Oval-Tonal-Clay.jpg",
  ])
    assert.equal(savedPortrait(path), null, path);
});

test("another voice takes its own hair and loses a beard", () => {
  const man: Portrait = { ...firstPortrait("male", "english"), hair: "Shaved", beard: "Full" };
  assert.deepEqual(voiced(man, "male"), man);
  const woman = voiced(man, "female");
  assert.deepEqual([woman.voice, woman.hair, woman.beard], ["female", "Long", "None"]);
  // Hair both voices have is kept.
  assert.equal(voiced({ ...man, hair: "Curls" }, "female").hair, "Curls");
});

test("older prints take the reciter’s name and a saved second line can stay blank", () => {
  const p = firstPortrait("male", "arabic");
  const old = "arabic-check/portrait-v1-male-Short-None-bare-Oval-Tonal-Clay-QXJhYmlj.jpg";
  assert.deepEqual(savedPortrait(old), { ...p, words: "Arabic" });
  assert.equal(firstPortrait("male", "arabic", "Samir").second, "Samir");
  assert.equal(savedPortrait(old, "Samir")?.second, "Samir");
  assert.notEqual(portraitPath("arabic-check", { ...p, words: "Arabic" }), old);
  const files = new Set<string>();
  for (const words of ["", "العربية", "語".repeat(WORDS)]) {
    for (const second of ["", "Samir", "語".repeat(NAME_LENGTH)]) {
      const print = { ...p, words, second };
      const path = portraitPath("arabic-check", print);
      assert.match(path, /portrait-v3-/);
      assert.deepEqual(savedPortrait(path.replace("portrait-v3-", "portrait-v2-")), print);
      assert.ok(path.length <= 300);
      assert.deepEqual(savedPortrait(path, "Another name"), print);
      files.add(path);
    }
  }
  assert.equal(files.size, 9);
});
