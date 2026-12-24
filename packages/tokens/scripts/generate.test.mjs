import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { generateCss, generateKotlin, generateSwift, springEasing, validate } from "./generate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = JSON.parse(readFileSync(join(root, "tokens.json"), "utf8"));
/** A copy of the manifest with one change, for the cases the validator must refuse. */
const changed = (edit) => {
  const t = structuredClone(tokens);
  edit(t);
  return t;
};

describe("generateCss", () => {
  const css = generateCss(tokens);

  test("names every color in the light root and the dark theme", () => {
    for (const k of Object.keys(tokens.color)) {
      const declarations = css.match(new RegExp(`--color-${k}: `, "g")) ?? [];
      // light root, dark theme, .appearance-dark, and the @theme mapping
      assert.ok(declarations.length >= 4, `--color-${k} appears ${declarations.length} times`);
    }
    assert.match(css, /^:root \{/m);
    assert.match(css, /^:root\[data-theme='dark'\] \{/m);
  });

  test("never declares a color as itself", () => {
    // `--color-x: var(--color-x)` is a cycle wherever the unlayered blocks do not reach.
    assert.doesNotMatch(css, /--color-([\w-]+): var\(--color-\1\)/);
  });

  test("the system dark theme applies only when no explicit theme is set", () => {
    assert.match(css, /@media \(prefers-color-scheme: dark\) \{\n:root:not\(\[data-theme\]\) \{/);
  });

  test("writes a type role as a theme variable and as a utility class", () => {
    for (const k of Object.keys(tokens.type)) {
      assert.match(css, new RegExp(`--text-${k}: [\\d.]+rem;`), k);
      assert.match(css, new RegExp(`:where\\(\\.text-${k}\\) \\{ font-family: var\\(--font-`), k);
    }
  });

  test("takes the breakpoints and the curves from the manifest", () => {
    assert.ok(css.includes(`--breakpoint-md: ${tokens.breakpoint.md / 16}rem;`));
    assert.ok(css.includes(`@media (width < ${tokens.breakpoint.md / 16}rem)`));
    assert.ok(
      css.includes(`--ease-standard: cubic-bezier(${tokens.motion.curve.standard.join(", ")});`),
    );
    assert.match(css, /--spacing-section-lg: clamp\(4rem, 6vw, 6rem\);/);
  });

  test("names every layer in Tailwind's z-index namespace", () => {
    for (const [k, v] of Object.entries(tokens.layer))
      if (k !== "note") assert.ok(css.includes(`--z-index-${k}: ${v};`), k);
  });

  test("carries the surfaces and the press gesture", () => {
    for (const cls of [
      ".glass",
      ".bar-glass",
      ".bar-float",
      ".glass-float",
      ".glass-prominent",
      ".glass-tinted",
      ".card-surface",
      ".glass-rest",
      ".panel-surface",
    ])
      assert.ok(css.includes(`  ${cls} {`), cls);
    assert.ok(css.includes(".press:active"));
    assert.ok(css.includes(".focus-ring:focus-visible"));
  });

  test("presses as liquid glass: grows on a spring and lights from within", () => {
    assert.ok(css.includes(`transform: scale(${tokens.motion.press["scale-web"]})`));
    assert.ok(tokens.motion.press["scale-web"] > 1, "glass grows under a press");
    assert.ok(
      css.includes(
        `.swell:hover { --press-light: 0.35; scale: ${tokens.motion.press["card-hover"]}; }`,
      ),
    );
    assert.ok(tokens.motion.press["card-press"] > tokens.motion.press["card-hover"]);
    assert.ok(css.includes("@property --press-light"));
    assert.equal(css.includes("@media (pointer: coarse)"), false);
    assert.ok(css.includes(".press { transition: transform var(--duration-spring-release)"));
    assert.match(css, /--ease-spring-release: linear\(0, /);
  });

  test("samples a spring that settles on its target", () => {
    for (const k of ["press", "release", "light"]) {
      const { ms, easing } = springEasing(tokens.motion.spring[k]);
      const points = easing.slice(7, -1).split(", ").map(Number);
      assert.equal(points[0], 0, k);
      assert.equal(points.at(-1), 1, k);
      assert.ok(ms >= tokens.motion.spring[k].duration * 1000 * 0.8, k);
    }
    const bounce = springEasing({ duration: 0.5, bounce: 0.42 }).easing;
    assert.ok(Math.max(...bounce.slice(7, -1).split(", ").map(Number)) > 1, "a bounce overshoots");
  });

  test("sets the focus ring off the control at the manifest's width", () => {
    assert.ok(css.includes(`--focus-width: ${tokens.focus.width}px;`));
    assert.ok(css.includes(`--focus-offset: ${tokens.focus.offset}px;`));
    assert.ok(tokens.focus.offset > 0, "a flush ring vanishes on an accent fill");
  });

  test("has no hole where a token was missing", () => {
    assert.equal(css.includes("undefined"), false);
    assert.equal(css.includes("NaN"), false);
    assert.equal(css.includes("note"), false);
    assert.ok(css.startsWith("/* GENERATED from tokens.json."));
    assert.ok(css.endsWith("}\n"));
  });
});

describe("validate", () => {
  test("accepts the manifest", () => {
    validate(tokens);
  });

  test("refuses a role whose face does not exist", () => {
    assert.throws(
      () => validate(changed((t) => (t.type.body.face = "voise"))),
      /type\.body\.face names no face: voise/,
    );
  });

  test("refuses a role below its face's floor", () => {
    assert.throws(
      () => validate(changed((t) => (t.type.caption.size = 11))),
      /type\.caption is 11, below the interface face's floor of 12/,
    );
  });

  test("allows a small badge but keeps its own minimum", () => {
    assert.doesNotThrow(() => validate(changed((t) => (t.type.badge.size = 11))));
    assert.throws(
      () => validate(changed((t) => (t.type.badge.size = 10))),
      /type\.badge is 10, below the interface face's floor of 11/,
    );
  });

  test("refuses a phone role that does not exist", () => {
    assert.throws(() => validate(changed((t) => (t.type.hero.phone = "titel"))), /hero\.phone/);
  });

  test("refuses a layer that is not a whole number", () => {
    assert.throws(
      () => validate(changed((t) => (t.layer.sheet = 15.5))),
      /layer\.sheet is not a whole number/,
    );
  });

  test("refuses a missing value the outputs need", () => {
    assert.throws(
      () => validate(changed((t) => delete t.material["sheen-depth"])),
      /material\.sheen-depth/,
    );
    assert.throws(() => validate(changed((t) => delete t.motion.enter)), /motion\.enter\.rise/);
  });
});

describe("contrast", () => {
  const rgb = (s) => {
    const n = Number.parseInt(s.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const channel = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (s) => {
    const [r, g, b] = rgb(s).map(channel);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  // Every ink that sets text, on every opaque ground it sits on, reads at AA in both appearances.
  for (const mode of ["light", "dark"])
    for (const ink of ["ink-1", "ink-2", "ink-3", "accent", "danger", "success"])
      for (const ground of ["page", "band", "panel", "card", "inset"])
        test(`${ink} on ${ground} in ${mode}`, () => {
          const r = ratio(tokens.color[ink][mode], tokens.color[ground][mode]);
          assert.ok(r >= 4.5, `${r.toFixed(2)}:1`);
        });
});

describe("generateSwift", () => {
  const swift = generateSwift(tokens);

  test("writes Quran Study's own colors and roles apart from the shared ones", () => {
    assert.match(swift, /public enum Study \{/);
    for (const k of Object.keys(tokens.study.color)) {
      const name = k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
      assert.match(swift, new RegExp(`^      public static let ${name} = SwiftUI\\.Color\\(`, "m"));
    }
    for (const k of Object.keys(tokens.study.type))
      assert.match(
        swift,
        new RegExp(`^      public static let ${k} = TextRole\\(face: \\.voice`, "m"),
      );
    // Only the Swift is written: the site and the Android app do not draw it.
    assert.doesNotMatch(generateCss(tokens), /rubric/);
    assert.doesNotMatch(generateKotlin(tokens), /rubric/);
  });

  test("refuses a study color that is not a color and a study role under its face's floor", () => {
    assert.throws(
      () => validate(changed((t) => (t.study.color.paper.dark = "cream"))),
      /study\.color\.paper\.dark/,
    );
    assert.throws(
      () => validate(changed((t) => (t.study.type.small.size = 12))),
      /study\.type\.small/,
    );
  });

  test("declares the tokens enum with a color and a role for each token", () => {
    assert.ok(swift.startsWith("// GENERATED from tokens.json."));
    assert.ok(swift.includes("public enum WSTokens {"));
    assert.equal(
      (swift.match(/public static let \w+ = SwiftUI\.Color\(light:/g) ?? []).length,
      Object.keys(tokens.color).length + Object.keys(tokens.study.color).length,
    );
    assert.equal(
      (swift.match(/= TextRole\(face:/g) ?? []).length,
      Object.keys(tokens.type).length + Object.keys(tokens.study.type).length,
    );
    assert.equal(swift.includes("undefined"), false);
  });

  test("sizes a role from the manifest, not from its text style alone", () => {
    assert.ok(swift.includes("ScaledMetric(wrappedValue: role.size, relativeTo: role.textStyle)"));
    assert.ok(swift.includes("Font.system(size: s,"));
    assert.ok(
      swift.includes(
        `public static let display = TextRole(face: .interface, size: ${tokens.type.display.size},`,
      ),
    );
    assert.match(swift, /public static let display = TextRole\(.*compactRoles: \[hero\]\)/);
  });

  test("switches its colors to dark on the Mac as on iOS", () => {
    assert.ok(swift.includes("NSColor(name: nil)"));
    assert.ok(swift.includes(".darkAqua"));
  });

  test("carries the material, the figures and the curves", () => {
    assert.ok(
      swift.includes(`public static let sheenDepth: CGFloat = ${tokens.material["sheen-depth"]}`),
    );
    assert.ok(swift.includes(`public static let hero: CGFloat = ${tokens.figure.hero}`));
    assert.ok(swift.includes(".timingCurve(0.2, 0, 0, 1, duration: duration)"));
  });
});

describe("generateKotlin", () => {
  const kotlin = generateKotlin(tokens);

  test("declares a tone for each color and a role for each type", () => {
    assert.ok(kotlin.startsWith("// GENERATED from tokens.json."));
    assert.ok(kotlin.includes("object WSTokens {"));
    assert.equal(
      (kotlin.match(/^ {4}val \S+ = Tone\(rgba\(/gm) ?? []).length,
      Object.keys(tokens.color).length,
    );
    assert.equal(
      (kotlin.match(/= TextRole\(Face\./g) ?? []).length,
      Object.keys(tokens.type).length,
    );
    assert.ok(kotlin.includes("val accent = Tone(rgba(52, 30, 118, 1f), rgba(154, 132, 234, 1f))"));
  });

  test("writes a role after the role a phone takes in its place", () => {
    // An object's values are made in the order written, so a role named before it exists is null.
    for (const [k, v] of Object.entries(tokens.type)) {
      if (!v.phone) continue;
      const at = (role) =>
        kotlin.indexOf(`    val ${role.replace(/-(\w)/g, (_, c) => c.toUpperCase())} = TextRole(`);
      const own = at(k);
      const named = at(v.phone);
      assert.ok(named >= 0 && named < own, `${k} stands before ${v.phone}`);
    }
    assert.match(kotlin, /val display = TextRole\(.*, hero\)/);
  });

  test("carries the spacing, the radii and the curves", () => {
    assert.ok(kotlin.includes(`    val md = ${tokens.space.md}.dp`));
    assert.ok(kotlin.includes(`    val card = ${tokens.radius.card}.dp`));
    assert.ok(kotlin.includes("val standard = CubicBezierEasing(0.2f, 0f, 0f, 1f)"));
    assert.ok(kotlin.includes(`const val quranFace = "${tokens.face.arabic.app}"`));
  });

  test("has no hole where a token was missing", () => {
    assert.equal(kotlin.includes("undefined"), false);
    assert.equal(kotlin.includes("NaN"), false);
    assert.equal(/\bnote\b/.test(kotlin), false);
  });

  test("quotes a name Kotlin keeps for itself", () => {
    const t = structuredClone(tokens);
    t.space.in = 4;
    assert.ok(generateKotlin(t).includes("    val `in` = 4.dp"));
  });
});
