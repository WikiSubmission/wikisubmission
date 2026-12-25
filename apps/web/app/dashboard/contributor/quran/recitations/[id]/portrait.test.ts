import assert from "node:assert/strict";
import test from "node:test";
import { TRANSLATIONS } from "@ws/quran";
import {
  faces,
  inscription,
  type Paper,
  type Portrait,
  papers,
  portraitPath,
  savedPortrait,
  skins,
} from "./portrait.ts";

test("portraits use the native name and can leave the corner clear", () => {
  assert.equal(inscription("persian"), "فارسی");
  assert.equal(inscription("arabic"), "العربية");
  assert.equal(inscription(""), "");
  for (const [id, t] of Object.entries(TRANSLATIONS)) assert.equal(inscription(id), t.native);
});
test("each choice has its own reusable file and leaves photos alone", () => {
  const paths = new Set<string>();
  for (const female of [false, true])
    for (const alternate of [false, true])
      for (const beard of female ? [false] : [false, true])
        for (const face of Object.keys(faces) as Portrait["face"][])
          for (const skin of Object.keys(skins) as Portrait["skin"][])
            for (const paper of Object.keys(papers) as Paper[])
              for (const language of ["", "english", "persian"]) {
                const portrait = { female, alternate, beard, face, skin, paper, language };
                const path = portraitPath("english-check", portrait);
                assert.deepEqual(savedPortrait(path), portrait);
                assert.ok(!paths.has(path));
                paths.add(path);
              }
  assert.equal(savedPortrait("english-check/photo.jpg"), null);
  assert.equal(savedPortrait(""), null);
});
