import { TRANSLATIONS, type Translation } from "@ws/quran";
import { designTokens } from "@ws/tokens";
import { languageLabel } from "../../../../../../lib/quran/recitations.ts";

type Tone = "clay" | "indigo" | "teal" | "sage" | "amber" | "rose" | "plum";

// Each print pairs a dark silhouette with a contrasting voice and a light or dark ground.
export const papers = {
  Clay: ["plum", "amber", "clay", false],
  Denim: ["indigo", "indigo", "amber", true],
  Olive: ["sage", "sage", "clay", false],
  Berry: ["plum", "rose", "rose", false],
  Lagoon: ["teal", "teal", "amber", true],
  Honey: ["amber", "amber", "rose", false],
  Iris: ["indigo", "plum", "rose", false],
  Pine: ["sage", "sage", "amber", true],
  Cherry: ["rose", "rose", "clay", true],
  Violet: ["plum", "plum", "rose", true],
  Copper: ["amber", "clay", "teal", false],
  Ocean: ["teal", "indigo", "teal", false],
} as const satisfies Record<string, readonly [Tone, Tone, Tone, boolean]>;

// All profiles meet the hair at the temple, the voice at the lips and the neck under the jaw.
export const faces = {
  Oval: "C186 97 190 110 186 122 C184 131 209 147 209 153 Q209 158 195 159 L199 169 Q204 174 184 182 Q207 185 194 194 C190 200 204 217 181 219 L153 218",
  Round:
    "Q202 108 193 129 C189 138 210 143 207 153 Q206 158 195 159 Q205 171 202 175 L184 182 Q209 185 199 196 C202 214 187 228 153 218",
  Angular:
    "L190 106 L186 121 L216 152 Q217 157 195 159 L202 173 L184 182 L201 187 L196 196 L201 213 L189 225 L153 218",
  Narrow:
    "Q178 99 176 119 C181 132 199 138 205 158 L191 162 L196 174 L184 182 Q199 186 190 194 C184 202 199 215 177 227 L153 218",
};
export const skins = {
  Tonal: null,
  Fair: 0.69,
  Light: 0.5,
  Medium: 0.25,
  Tan: 0.02,
  Brown: -0.22,
  Deep: -0.49,
};
export type Paper = keyof typeof papers;
export type Voice = "female" | "male";

// The hair a voice is offered, the first being the one a new portrait starts with.
export const hairs = {
  female: ["Long", "Bun", "Bob", "Curls"],
  male: ["Short", "Curls", "Long", "Shaved"],
} as const satisfies Record<Voice, readonly string[]>;
// What grows on a man's face, by what an editor calls it.
export const beards = {
  None: "None",
  Stubble: "Stubble",
  Mustache: "Mustache",
  Goatee: "Goatee",
  Full: "Beard",
  Long: "Long beard",
};
export type Beard = keyof typeof beards;

export interface Portrait {
  voice: Voice;
  hair: string;
  beard: Beard;
  glasses: boolean;
  face: keyof typeof faces;
  skin: keyof typeof skins;
  paper: Paper;
  /** What is written at the upper right, or nothing. */
  english: string;
  native: string;
  /** The reciter’s name sits over the shoulder at the lower left. */
  reciter: string;
}

/** The most that fits the corner at a size still read on a small card. */
export const WORDS = 24;
export const NAME_LENGTH = 30;

/** A language in its own script: what a new portrait says until an editor writes something else. */
export const inscription = (language: string) =>
  language === "arabic" ? "العربية" : (TRANSLATIONS[language as Translation]?.native ?? "");

export function languageLines(language: string) {
  const english = languageLabel(language);
  const native = inscription(language);
  return { english, native: native === english ? "" : native };
}

/** Keep any line the editor changed when the recitation changes language. */
export function changeLanguage(p: Portrait, from: string, to: string): Portrait {
  const before = languageLines(from);
  const after = languageLines(to);
  return {
    ...p,
    english: p.english === before.english ? after.english : p.english,
    native: p.native === before.native ? after.native : p.native,
  };
}

/** Whether words are written right to left, in the Arabic or the Hebrew script. */
export const arabicScript = (words: string) =>
  /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(words);

/** The portrait a recitation starts from, before anything is chosen. */
export const firstPortrait = (voice: Voice, language: string, name = ""): Portrait => ({
  voice,
  hair: hairs[voice][0],
  beard: "None",
  glasses: false,
  face: "Oval",
  skin: "Tonal",
  paper: "Clay",
  ...languageLines(language),
  reciter: name,
});

/** A portrait as another voice: the hair that voice has, and no beard on a woman. */
export function voiced(p: Portrait, voice: Voice): Portrait {
  const offered: readonly string[] = hairs[voice];
  return {
    ...p,
    voice,
    hair: offered.includes(p.hair) ? p.hair : hairs[voice][0],
    beard: voice === "male" ? p.beard : "None",
  };
}

type Rgb = readonly [number, number, number];
const sheet = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
// The clay sheet is the system's orange with its blue taken down, so it sits beside the tiles' own.
const CLAY: Rgb = [...sheet(designTokens.color.warning.light).slice(0, 2), 42] as unknown as Rgb;
// One brown, lightened and darkened into every skin: a figure's skin is paper, never a likeness.
const SKIN: Rgb = [158, 98, 66];

/** A sheet lightened toward white (above 0) or darkened toward black (below), as a canvas color. */
function ink(tone: Tone | Rgb, light: number) {
  const channels =
    typeof tone !== "string"
      ? tone
      : tone === "clay"
        ? CLAY
        : sheet(designTokens.color[`tile-${tone}`].light);
  return `rgb(${channels.map((c) => Math.round(c * (1 - Math.abs(light)) + 255 * Math.max(0, light))).join(",")})`; // tokens-allow: a canvas takes its color as a string
}

// Fit each line to its own width so a long name leaves the language at full strength.
function lettering(c: CanvasRenderingContext2D, p: Portrait) {
  const [figure, ground, sound, night] = papers[p.paper];
  const title = night ? ink(ground, 0.96) : ink(figure, -0.65);
  const name = ink(sound, 0.79);
  let top = 20;
  for (const [text, color, alignment, width] of [
    [p.english, title, "right", 145],
    [p.native, title, "right", 145],
    [p.reciter, name, "left", 175],
  ] as const) {
    c.textAlign = alignment;
    const line = text.trim();
    if (!line) continue;
    const rtl = arabicScript(line);
    c.direction = rtl ? "rtl" : "ltr";
    c.fillStyle = color;
    const face = rtl ? designTokens.face.naskh : designTokens.face.interface;
    for (let size: number = designTokens.type["page-title"].size; size > 0; size--) {
      c.font = `800 ${size}px ${face.stack}`;
      const m = c.measureText(line);
      const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      if (
        Math.max(m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight) > width ||
        height > 37
      )
        continue;
      if (alignment === "right") {
        c.fillText(line, 340 - m.actualBoundingBoxRight, top + m.actualBoundingBoxAscent);
        top += height + 7;
      } else {
        c.fillText(line, 20 + m.actualBoundingBoxLeft, 340 - m.actualBoundingBoxDescent);
      }
      break;
    }
  }
}

const SHAPES = {
  jaw: "M112 144 C132 182 142 196 177 191 Q204 186 201 203 Q210 228 184 239 C135 232 108 200 112 144Z",
  longJaw:
    "M112 144 C130 185 147 197 175 192 Q204 183 203 206 C205 222 219 252 190 274 Q114 247 112 144Z",
  mustache: "M159 183 C170 174 171 161 193 162 Q201 168 198 175 C182 171 175 184 159 183Z",
  goatee: "M164 193 Q179 188 195 194 Q209 223 181 235 Q166 227 164 193Z",
  short:
    "M74 203 C23 166 29 76 83 56 C116 43 146 61 176 37 Q180 48 174 57 L188 51 Q185 86 141 89 C126 94 146 106 124 127 L119 156 L96 149Z",
  curls:
    "M75 203 Q50 194 49 170 Q26 163 36 139 Q17 115 39 99 Q29 76 59 68 Q59 45 89 49 Q106 26 131 43 Q153 27 166 46 Q194 45 183 73 Q180 90 147 91 Q150 113 126 124 L119 154 L97 146Z",
  swept: "M171 78 C158 120 114 122 86 166 L75 205 C22 174 24 65 101 50 Q147 40 171 78Z",
};

// The small choices show the part being changed, clear of the lettering and the circular crop.
export type Detail = "Face" | "Skin" | "Hair" | "Facial hair" | "Glasses";
const crops: Record<Detail, readonly [number, number, number]> = {
  Face: [159, 176, 195],
  Skin: [133, 169, 225],
  Hair: [112, 146, 245],
  "Facial hair": [159, 225, 165],
  Glasses: [157, 154, 130],
};

// Coordinates are in the square of the original drawing. The picker and the file use the same plates.
export function drawPortrait(canvas: HTMLCanvasElement, p: Portrait, view?: Detail | "Color") {
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("Could not open the picture.");
  const [x, y, width] = view && view !== "Color" ? crops[view] : [180, 180, 360];
  const scale = canvas.width / width;
  c.setTransform(scale, 0, 0, scale, (width / 2 - x) * scale, (width / 2 - y) * scale);
  const [figure, ground, sound, night] = papers[p.paper];
  const dark = ink(figure, -0.65);
  const hairInk = ink(figure, -0.44);
  const cut = (path: Path2D | string, color: string, rule: CanvasFillRule = "nonzero") => {
    const shape = typeof path === "string" ? new Path2D(path) : path;
    c.shadowOffsetX = -scale;
    c.shadowOffsetY = scale;
    c.shadowBlur = scale * 1.6;
    c.shadowColor = `${designTokens.color["ink-1"].light}60`;
    c.fillStyle = color;
    c.fill(shape, rule);
    c.shadowColor = "transparent";
  };
  c.fillStyle = ink(ground, night ? -0.23 : 0.8);
  c.fillRect(-40, -40, 440, 440);
  const sun = new Path2D();
  sun.arc(60, 190, 110, 0, Math.PI * 2);
  cut(sun, ink(ground, night ? 0.16 : 0.52));

  c.save();
  c.translate(-6, 22);
  // A fan of widening bands leaves the corner clear for both lines.
  for (let i = 3; i >= 0; i--) {
    const arc = new Path2D();
    const r = 22 + i * 22 + i * i * 3;
    const angle = 0.49 + i * 0.045;
    arc.arc(204, 182, r + 14 + i * 6, -angle, angle);
    arc.arc(204, 182, r, angle, -angle, true);
    arc.closePath();
    cut(arc, ink(sound, night ? 0.78 - i * 0.17 : -0.1 + i * 0.19));
  }

  const female = p.voice === "female";
  const look = `${p.voice} ${p.hair}`;
  // What falls behind the head goes down first.
  if (look === "female Bun") cut("M76 82 C76 39 18 38 15 76 C11 122 67 121 76 82Z", dark);
  if (look === "female Long")
    cut("M50 118 C39 162 63 185 30 241 Q-3 300 35 348 L133 283 L123 123Z", dark);
  if (look === "female Bob") cut("M50 112 C30 170 40 222 70 240 L126 238 L123 123Z", dark);
  if (look === "female Curls")
    cut(
      "M60 100 Q22 120 34 160 Q12 188 34 214 Q26 248 62 256 Q84 272 108 252 L128 236 L123 123Z",
      dark,
    );
  if (look === "male Long") cut("M52 112 C32 170 38 226 72 252 L128 246 L123 123Z", dark);

  const complexion = skins[p.skin] ?? (night ? 0.63 : 0.48);
  const skinInk = (shade: number) => ink(SKIN, complexion - shade);
  cut(
    `M76 243 C90 209 48 180 48 129 C44 47 146 29 174 83 ${faces[p.face]} Q147 230 149 264 L113 288Z`,
    skinInk(0),
  );
  cut("M153 218 Q122 211 108 196 Q124 221 148 238Z", skinInk(0.14));
  cut("M184 182 L196 178 L194 183Z", dark);

  const covered = p.hair === "Bob" || (!female && p.hair === "Long");
  if (p.hair === "Curls") {
    cut(SHAPES.curls, hairInk);
    cut(
      "M43 121 Q50 99 67 107 Q71 79 94 90 Q112 66 136 81 Q116 77 99 103 Q78 93 74 119 Q54 111 43 121Z",
      ink(figure, -0.2),
    );
  } else if (p.hair === "Short") {
    cut(SHAPES.short, hairInk);
    cut("M50 118 C69 50 129 92 174 57 C141 104 86 64 50 118Z", ink(figure, -0.16));
  } else if (p.hair === "Shaved") {
    cut("M74 201 C25 125 56 44 144 65 Q95 65 88 139Z", skinInk(0.11));
  } else if (p.hair === "Bun") {
    cut(SHAPES.swept, hairInk);
    cut("M44 128 Q110 124 157 68 Q141 114 44 137Z", dark);
  } else if (covered) {
    cut(
      "M173 81 C147 91 131 113 132 154 Q133 207 116 240 Q80 252 43 226 C63 179 10 95 74 59 Q131 25 173 81Z",
      hairInk,
    );
    cut("M64 222 Q96 193 83 137 Q75 85 150 68 Q95 88 99 141 Q108 197 64 222Z", ink(figure, -0.24));
  } else {
    cut(SHAPES.swept, hairInk);
    cut("M165 71 Q146 90 96 104 Q135 101 165 71Z", ink(figure, -0.2));
  }
  if (!female) {
    const beardInk = p.beard === "Stubble" ? skinInk(0.2) : hairInk;
    if (p.beard === "Long") cut(SHAPES.longJaw, beardInk);
    if (p.beard === "Full" || p.beard === "Stubble") cut(SHAPES.jaw, beardInk);
    if (p.beard === "Goatee") cut(SHAPES.goatee, beardInk);
    if (p.beard !== "None") cut(SHAPES.mustache, beardInk);
  }
  if (!covered) cut("M119 153 C102 121 78 146 99 170 Q105 179 117 175", skinInk(0));
  if (p.glasses) {
    // One lens seen from the side, and its arm back to the ear.
    const lens = new Path2D();
    lens.ellipse(181, 130, 13, 17, 0, 0, Math.PI * 2);
    lens.moveTo(190, 130);
    lens.ellipse(181, 130, 9, 13, 0, 0, Math.PI * 2);
    cut(lens, dark, "evenodd");
    cut("M170 123 L105 139 L110 143 L170 129Z", dark);
  }
  // A folded collar and a reciter cut for the lit shoulder.
  cut("M-15 360 Q-10 282 78 241 L149 263 Q225 285 250 360Z", dark);
  cut("M-15 360 Q-6 287 77 248 Q140 295 152 360Z", ink(figure, -0.29));
  cut("M75 244 L79 219 L154 255 L163 276Z", ink(figure, 0.09));
  cut("M75 244 L163 276 L134 276Z", hairInk);
  if (look === "female Long") cut("M55 156 C83 244 9 257 26 350 C45 267 129 257 86 166Z", hairInk);
  c.restore();
  if (!view) lettering(c, p);

  // Fixed grain keeps the same paper on every redraw.
  const image = c.getImageData(0, 0, canvas.width, canvas.height);
  let seed = 17;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = (seed >>> 28) - 7;
    for (let j = i; j < i + 3; j++) image.data[j] = (image.data[j] ?? 0) + grain;
  }
  c.putImageData(image, 0, 0);
}

const b64 = {
  to: (text: string) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(text)))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, ""),
  from: (code: string) =>
    new TextDecoder().decode(
      Uint8Array.from(atob(code.replaceAll("-", "+").replaceAll("_", "/")), (ch) =>
        ch.charCodeAt(0),
      ),
    ),
};

// The name says every choice, so the same portrait is the same file and a kept one opens as it was
// built. The words go last, encoded, since a file's name takes few characters as they are. The
// version keeps a revised drawing from reusing a cached file.
export function portraitPath(id: string, p: Portrait) {
  const words = [p.english, p.native, p.reciter]
    .map((line) => line.trim())
    .join("\n")
    .trimEnd();
  const parts = [p.voice, p.hair, p.beard, p.glasses ? "glasses" : "bare", p.face, p.skin, p.paper];
  return `${id}/portrait-v4-${parts.join("-")}${words ? `-${b64.to(words)}` : ""}.jpg`;
}

export function savedPortrait(path: string, name = "", language = ""): Portrait | null {
  const match =
    /\/portrait-v([1234])-(female|male)-([A-Za-z]+)-([A-Za-z]+)-(glasses|bare)-([A-Za-z]+)-([A-Za-z]+)-([A-Za-z]+)(?:-([\w-]+))?\.jpg$/.exec(
      path,
    );
  if (!match) return null;
  const [, version, voice, hair, beard, glasses, face, skin, paper, code] = match;
  const offered: readonly string[] = hairs[voice as Voice];
  if (
    !hair ||
    !beard ||
    !face ||
    !skin ||
    !paper ||
    !offered.includes(hair) ||
    !Object.hasOwn(beards, beard) ||
    !Object.hasOwn(faces, face) ||
    !Object.hasOwn(skins, skin) ||
    !Object.hasOwn(papers, paper)
  )
    return null;
  let english = "";
  let native = "";
  let reciter = "";
  try {
    const lines = code ? b64.from(code).split("\n") : [];
    if (version === "4") {
      [english = "", native = "", reciter = ""] = lines;
    } else {
      // Older portraits had one language line. Keep custom words and intentional blanks.
      const original = lines[0] ?? "";
      if (original && original === inscription(language)) {
        ({ english, native } = languageLines(language));
      } else {
        english = original;
      }
      reciter = version === "1" ? name : (lines[1] ?? "");
    }
  } catch {
    return null;
  }
  return {
    voice: voice as Voice,
    hair,
    beard: beard as Beard,
    glasses: glasses === "glasses",
    face: face as keyof typeof faces,
    skin: skin as keyof typeof skins,
    paper: paper as Paper,
    english,
    native,
    reciter,
  };
}
