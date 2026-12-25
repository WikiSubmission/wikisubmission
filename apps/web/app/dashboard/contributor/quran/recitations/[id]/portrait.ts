import { TRANSLATIONS, type Translation } from "@ws/quran";
import { designTokens } from "@ws/tokens";

type Tone = "clay" | "indigo" | "teal" | "sage" | "amber" | "rose" | "plum";

// The ink for the figure, the paper and the voice, in that order.
export const papers = {
  Clay: ["clay", "clay", "clay"],
  Denim: ["indigo", "indigo", "indigo"],
  Olive: ["sage", "sage", "amber"],
  Berry: ["plum", "rose", "rose"],
  Lagoon: ["teal", "teal", "indigo"],
  Honey: ["amber", "amber", "amber"],
  Iris: ["indigo", "plum", "rose"],
  Pine: ["sage", "teal", "sage"],
  Cherry: ["rose", "rose", "plum"],
  Violet: ["plum", "plum", "indigo"],
  Copper: ["amber", "rose", "teal"],
  Ocean: ["teal", "indigo", "teal"],
} as const satisfies Record<string, readonly [Tone, Tone, Tone]>;

// The hairline, neck and opening of the mouth meet the same points on every profile.
export const faces = {
  Oval: "Q190 107 188 121 C184 135 211 144 210 152 Q209 157 198 158 Q194 163 202 170 Q205 175 190 179 L184 182 Q199 183 199 188 Q199 192 192 194 C188 199 201 216 182 219 L153 218",
  Round:
    "Q196 99 194 121 Q190 136 204 144 Q222 157 197 161 Q194 165 203 171 Q211 178 184 182 Q209 185 199 194 L196 199 Q190 225 153 218",
  Angular:
    "L185 106 Q189 116 185 122 L211 151 Q216 157 197 160 L202 171 Q205 176 184 182 Q208 184 196 194 L200 211 L191 222 L153 218",
  Narrow:
    "Q180 98 179 116 Q204 137 207 159 Q206 162 192 163 L197 174 L184 182 Q201 187 191 193 Q186 197 191 207 Q193 217 175 225 L153 218",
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
  words: string;
}

/** The most that fits the corner at a size still read on a small card. */
export const WORDS = 24;

/** A language in its own script: what a new portrait says until an editor writes something else. */
export const inscription = (language: string) =>
  language === "arabic" ? "العربية" : (TRANSLATIONS[language as Translation]?.native ?? "");

/** Whether words are written right to left, in the Arabic or the Hebrew script. */
export const arabicScript = (words: string) =>
  /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(words);

/** The portrait a recitation starts from, before anything is chosen. */
export const firstPortrait = (voice: Voice, language: string): Portrait => ({
  voice,
  hair: hairs[voice][0],
  beard: "None",
  glasses: false,
  face: "Oval",
  skin: "Tonal",
  paper: "Clay",
  words: inscription(language),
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

/** The width the words have, from clear of the head to the margin. */
const ROOM = 143;

const SHAPES = {
  jaw: "M114 146 C133 186 158 202 186 191 Q202 188 201 202 Q209 225 179 236 Q111 217 114 146Z",
  longJaw:
    "M114 146 C133 186 158 202 186 191 Q204 188 203 204 Q216 248 186 264 Q150 262 132 228 Q112 200 114 146Z",
  mustache: "M175 168 Q187 158 196 162 Q200 168 197 175 Q187 171 175 178Z",
  goatee: "M173 193 Q185 188 195 194 Q205 212 191 228 Q176 234 167 217 Q166 201 173 193Z",
  short:
    "M77 209 Q35 158 44 110 Q54 58 113 54 L143 48 L139 53 Q165 48 173 58 L176 55 Q186 74 173 81 Q132 87 139 111 Q141 118 129 130 L125 150 L102 144 Q111 174 77 209Z",
  curls:
    "M77 209 Q57 201 52 171 Q30 163 42 138 Q23 112 48 97 Q40 73 73 68 Q77 44 104 52 Q126 34 148 52 Q179 43 181 71 Q175 93 137 98 Q145 117 122 126 L119 150 L102 146Z",
};

// Coordinates are in the square of the original drawing. The picker and the file use the same plates.
export function drawPortrait(canvas: HTMLCanvasElement, p: Portrait) {
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("Could not open the picture.");
  const scale = canvas.width / 360;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  const [figure, ground, sound] = papers[p.paper];
  const dark = ink(figure, -0.54);
  const hairInk = ink(figure, -0.27);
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
  c.fillStyle = ink(ground, 0.69);
  c.fillRect(0, 0, 360, 360);

  // Each band starts at the same mouth and opens a little wider than the last.
  for (let i = 5; i >= 0; i--) {
    const arc = new Path2D();
    const r = 24 + i * 16 + i * i * 2;
    const angle = 0.57 + i * 0.024;
    arc.arc(204, 183, r + 11 + i * 3, -angle, angle);
    arc.arc(204, 183, r, angle, -angle, true);
    arc.closePath();
    cut(arc, ink(sound, -0.12 + i * 0.15));
  }

  const female = p.voice === "female";
  const look = `${p.voice} ${p.hair}`;
  // What falls behind the head goes down first.
  if (look === "female Bun") cut("M71 91 C25 74 8 138 43 152 C76 163 89 127 71 91Z", dark);
  if (look === "female Long")
    cut("M50 118 C39 162 63 185 30 241 Q-3 300 35 348 L133 283 L123 123Z", dark);
  if (look === "female Bob") cut("M50 112 C30 170 40 222 70 240 L126 238 L123 123Z", dark);
  if (look === "female Curls")
    cut(
      "M60 100 Q22 120 34 160 Q12 188 34 214 Q26 248 62 256 Q84 272 108 252 L128 236 L123 123Z",
      dark,
    );
  if (look === "male Long") cut("M52 112 C32 170 38 226 72 252 L128 246 L123 123Z", dark);

  const complexion = skins[p.skin];
  const skinInk = (shade: number) =>
    complexion === null ? ink(figure, 0.16 - shade) : ink(SKIN, complexion - shade);
  cut(
    `M76 243 C90 209 48 180 48 129 C44 47 146 29 174 83 ${faces[p.face]} Q147 230 149 264 L113 288Z`,
    skinInk(0),
  );
  cut("M153 218 Q122 211 108 196 Q124 221 148 238Z", skinInk(0.14));
  cut("M184 182 L198 177 Q196 180 190 182Z", dark);

  // The ear shows unless the hair falls over it.
  let ear = true;
  if (female) {
    if (p.hair === "Long")
      cut(
        "M167 73 C174 102 142 135 116 145 L90 161 Q94 202 77 230 C61 257 20 262 24 318 C2 258 62 238 48 166 C21 57 119 29 167 73Z",
        ink(figure, -0.28),
      );
    if (p.hair === "Bun")
      cut(
        "M167 73 C174 102 142 135 116 145 L90 161 L74 203 C25 159 32 41 135 55 Q155 58 167 73Z",
        ink(figure, -0.28),
      );
    if (p.hair === "Bob") {
      cut(
        "M167 73 C174 102 142 135 124 146 Q130 192 120 232 Q86 248 56 230 C22 172 24 44 135 55 Q155 58 167 73Z",
        ink(figure, -0.28),
      );
      ear = false;
    }
    if (p.hair === "Curls")
      cut(
        "M86 238 Q56 234 52 206 Q24 198 32 166 Q10 140 32 114 Q20 80 54 70 Q62 38 98 46 Q124 24 152 46 Q186 40 184 74 Q176 98 140 102 Q148 122 124 130 L120 150 L104 148 Q112 190 102 216 Q104 234 86 238Z",
        ink(figure, -0.28),
      );
    if (p.hair !== "Curls") cut("M164 71 Q156 104 109 126 Q145 100 149 62Z", ink(figure, -0.39));
    if (p.hair === "Bun") cut("M44 128 Q110 124 157 68 Q141 114 44 137Z", dark);
  } else {
    if (p.hair === "Short") cut(SHAPES.short, hairInk);
    if (p.hair === "Curls") cut(SHAPES.curls, hairInk);
    // A shaved head keeps the shadow of where the hair grows.
    if (p.hair === "Shaved") cut(SHAPES.short, skinInk(0.1));
    if (p.hair === "Long") {
      cut(
        "M84 250 Q46 240 44 184 Q34 150 44 110 Q54 58 113 54 L143 48 L139 53 Q165 48 173 58 L176 55 Q186 74 173 81 Q132 87 139 111 Q141 118 129 130 L127 150 Q128 204 116 240 Q102 254 84 250Z",
        hairInk,
      );
      ear = false;
    }
    const beardInk = p.beard === "Stubble" ? skinInk(0.2) : ink(figure, -0.33);
    if (p.beard === "Long") cut(SHAPES.longJaw, beardInk);
    if (p.beard === "Full" || p.beard === "Stubble") cut(SHAPES.jaw, beardInk);
    if (p.beard === "Goatee") cut(SHAPES.goatee, beardInk);
    if (p.beard !== "None") cut(SHAPES.mustache, beardInk);
  }
  if (ear) cut("M119 153 C102 121 78 146 99 170 Q105 179 117 175", skinInk(0));
  if (p.glasses) {
    // One lens seen from the side, and its arm back to the ear.
    const lens = new Path2D();
    lens.ellipse(167, 129, 10, 12, 0, 0, Math.PI * 2);
    lens.ellipse(167, 129, 6.5, 8.5, 0, 0, Math.PI * 2);
    cut(lens, dark, "evenodd");
    cut("M158 124 L112 148 L113 152 L159 129Z", dark);
  }
  cut("M19 360 Q25 298 75 245 L80 221 L154 259 L157 279 Q190 319 204 360Z", ink(figure, -0.26));
  cut("M75 245 L80 221 L154 259 L157 293Z", ink(figure, -0.13));
  if (look === "female Long")
    cut(
      "M55 172 C83 244 23 257 33 345 C45 267 112 272 92 189 Q86 234 70 245 Q85 209 55 172Z",
      ink(figure, -0.36),
    );

  const words = p.words.trim();
  if (words) {
    c.fillStyle = dark;
    c.textAlign = "right";
    // Arabic script takes the naskh face: the system's own sets Persian and Urdu thin and slanted.
    const rtl = arabicScript(words);
    c.direction = rtl ? "rtl" : "ltr";
    const face = rtl ? designTokens.face.naskh : designTokens.face.interface;
    // Longer words are set smaller until they fit beside the head, then on two lines, never squeezed.
    const full = designTokens.type["page-title"].size;
    const fits = (lines: string[], size: number) => {
      c.font = `800 ${size}px ${face.stack}`;
      return lines.every((line) => c.measureText(line).width <= ROOM);
    };
    let lines = [words];
    let size = full;
    while (size > full * 0.65 && !fits(lines, size)) size -= 2;
    if (!fits(lines, size) && words.includes(" ")) {
      // The space nearest the middle, so neither line is left with one word of many.
      const middle = words.length / 2;
      const at = [...words.matchAll(/ /g)]
        .map((space) => space.index)
        .reduce((best, i) => (Math.abs(i - middle) < Math.abs(best - middle) ? i : best));
      lines = [words.slice(0, at), words.slice(at + 1)];
      while (size > full * 0.45 && !fits(lines, size)) size -= 2;
    }
    fits(lines, size);
    const first = lines.length > 1 ? 51 - size * 0.6 : 51;
    for (const [i, line] of lines.entries()) c.fillText(line, 338, first + i * size * 1.1, ROOM);
  }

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
  const words = p.words.trim();
  const parts = [p.voice, p.hair, p.beard, p.glasses ? "glasses" : "bare", p.face, p.skin, p.paper];
  return `${id}/portrait-v1-${parts.join("-")}${words ? `-${b64.to(words)}` : ""}.jpg`;
}

export function savedPortrait(path: string): Portrait | null {
  const match =
    /\/portrait-v1-(female|male)-([A-Za-z]+)-([A-Za-z]+)-(glasses|bare)-([A-Za-z]+)-([A-Za-z]+)-([A-Za-z]+)(?:-([\w-]+))?\.jpg$/.exec(
      path,
    );
  if (!match) return null;
  const [, voice, hair, beard, glasses, face, skin, paper, code] = match;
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
  let words = "";
  try {
    words = code ? b64.from(code) : "";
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
    words,
  };
}
