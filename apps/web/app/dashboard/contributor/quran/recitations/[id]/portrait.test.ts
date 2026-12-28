import assert from "node:assert/strict";
import test from "node:test";
import { TRANSLATIONS } from "@ws/quran";
import {
  type Beard,
  beards,
  changeCredit,
  changeLanguage,
  faces,
  firstPortrait,
  hairs,
  inscription,
  isPortraitPath,
  languageLines,
  NAME_LENGTH,
  type Paper,
  type Portrait,
  papers,
  portraitPath,
  sameDrawing,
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
  assert.equal(firstPortrait("female", "persian").native, "فارسی");
});

test("each choice has its own reusable file and leaves photos alone", () => {
  const paths = new Set<string>();
  const keep = (portrait: Portrait) => {
    const path = portraitPath("english-check", portrait);
    assert.match(path, /^english-check\/[\w-]+\.jpg$/, "a name Storage takes");
    assert.equal(isPortraitPath("english-check", path), true);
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
                english: "",
                native: "",
                reciter: "",
              });
  // Words in any script, with spaces and marks, come back as written.
  for (const paper of Object.keys(papers) as Paper[])
    for (const words of ["English", "فارسی", "Sura by sura", "தமிழ் - 1/2?", "x".repeat(WORDS)])
      keep({ ...firstPortrait("male", "english"), paper, english: words });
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

test("English comes first and the native line is optional", () => {
  assert.deepEqual(languageLines("arabic"), { english: "Arabic", native: "العربية" });
  for (const [id, t] of Object.entries(TRANSLATIONS)) {
    assert.deepEqual(languageLines(id), {
      english: t.label,
      native: t.native === t.label ? "" : t.native,
    });
  }
  const p = firstPortrait("male", "english", "Samir");
  const arabic = firstPortrait("male", "arabic", "Samir");
  assert.deepEqual(changeLanguage(p, "english", "arabic"), arabic);
  assert.deepEqual(changeLanguage({ ...arabic, english: "Custom" }, "arabic", "english"), {
    ...p,
    english: "Custom",
  });
});

test("older portraits keep custom labels and add English above the default native name", () => {
  const prefix = "arabic-check/portrait-v";
  const parts = "-male-Short-None-bare-Oval-Tonal-Clay";
  const p = firstPortrait("male", "arabic", "Samir");
  assert.deepEqual(savedPortrait(`${prefix}1${parts}-QXJhYmlj.jpg`, "Samir", "arabic"), {
    ...p,
    native: "",
  });
  const encoded = Buffer.from("العربية\nSamir").toString("base64url");
  for (const v of [2, 3]) {
    assert.deepEqual(savedPortrait(`${prefix + v + parts}-${encoded}.jpg`, "", "arabic"), p);
    assert.equal(savedPortrait(`${prefix + v + parts}.jpg`, "Samir", "arabic")?.english, "");
  }
});

test("each corner and each language line can be cleared independently", () => {
  const files = new Set<string>();
  for (const english of ["", "Arabic"])
    for (const native of ["", "العربية", "語".repeat(WORDS)])
      for (const reciter of ["", "Samir", "語".repeat(NAME_LENGTH)]) {
        const print = { ...firstPortrait("male", "arabic"), english, native, reciter };
        const path = portraitPath("arabic-check", print);
        assert.match(path, /portrait-v5-/);
        assert.ok(path.length <= 300);
        assert.deepEqual(savedPortrait(path, "Another name", "arabic"), print);
        files.add(path);
      }
  assert.equal(files.size, 18);
});

test("the picture action accepts only a current portrait in this reciter's folder", () => {
  const id = "english-check";
  const p = firstPortrait("male", "english", "John");
  const path = portraitPath(id, p);
  assert.equal(isPortraitPath(id, path), true);
  for (const rejected of [
    "",
    `${id}/photo.jpg`,
    `${id}/portrait-v5-photo.jpg`,
    portraitPath("other-id", p),
    path.replace("v5", "v4"),
    path.replace("Short", "Unknown"),
    path.replace(".jpg", ".png"),
    portraitPath(id, { ...p, reciter: "x".repeat(300) }),
  ]) {
    assert.equal(isPortraitPath(id, rejected), false, rejected);
  }
});

test("the portrait follows the player name until its credit is edited or cleared", () => {
  const r = { name: "Omar Ali", short_name: "Omar" };
  const p = firstPortrait("male", "arabic", "Omar");
  assert.equal(changeCredit(p, r, "name", "Omar A."), p);
  assert.equal(changeCredit(p, r, "short_name", "").reciter, r.name);
  assert.equal(changeCredit(p, r, "short_name", " O. Ali ").reciter, "O. Ali");
  const full = { ...p, reciter: r.name };
  assert.equal(changeCredit(full, { ...r, short_name: "" }, "name", "Omar A.").reciter, "Omar A.");
  for (const reciter of ["", "Custom"]) {
    const custom = { ...p, reciter };
    assert.equal(changeCredit(custom, r, "short_name", "O. Ali"), custom);
  }
});

test("thumbnail selection follows every drawing choice and ignores all three labels", () => {
  const p = firstPortrait("male", "arabic", "Omar");
  assert.ok(sameDrawing(p, firstPortrait("male", "persian", "Ali")));
  const changes: Partial<Portrait>[] = [
    { voice: "female" },
    { hair: "Crew" },
    { beard: "Light" },
    { face: "Angular" },
    { skin: "Tan" },
    { paper: "Olive" },
    { glasses: true },
  ];
  for (const change of changes) assert.equal(sameDrawing(p, { ...p, ...change }), false);
});
