import { TRANSLATIONS, type Translation } from "@ws/quran";
import { designTokens } from "@ws/tokens";
import { languageLabel, shortName } from "../../../../../../lib/quran/recitations.ts";

type Tone = "clay" | "indigo" | "teal" | "sage" | "amber" | "rose" | "plum";

// Each print pairs a dark silhouette with a contrasting voice and a light or dark ground.
export const papers = {
  Clay: ["amber", "clay", "clay", false],
  Denim: ["indigo", "indigo", "amber", true],
  Olive: ["sage", "sage", "clay", false],
  Berry: ["rose", "rose", "plum", false],
  Lagoon: ["teal", "teal", "amber", true],
  Honey: ["amber", "amber", "rose", false],
  Iris: ["plum", "plum", "indigo", false],
  Pine: ["sage", "sage", "amber", true],
  Cherry: ["rose", "rose", "clay", true],
  Violet: ["plum", "plum", "rose", true],
  Copper: ["teal", "amber", "clay", false],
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
  female: ["Long", "Waves", "Bun", "Bob", "Ponytail", "Curls", "Pixie"],
  male: ["Short", "Crew", "Parted", "Waves", "Curls", "Receding", "Long", "Shaved", "Bald"],
} as const satisfies Record<Voice, readonly string[]>;
// What grows on a man's face, by what an editor calls it.
export const beards = {
  None: "None",
  Stubble: "Stubble",
  Light: "Light beard",
  Trimmed: "Trimmed",
  Mustache: "Mustache",
  Goatee: "Goatee",
  Full: "Beard",
  Long: "Long beard",
};
export type Beard = keyof typeof beards;

export interface Portrait {
  voice: Voice;
  hair: (typeof hairs)[Voice][number];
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

/** A custom credit, including a blank one, belongs to the portrait alone. */
export function changeCredit(
  p: Portrait,
  reciter: Parameters<typeof shortName>[0],
  key: "name" | "short_name",
  value: string,
): Portrait {
  if (p.reciter !== shortName(reciter)) return p;
  const next = shortName({ ...reciter, [key]: value.trim() });
  return next === p.reciter ? p : { ...p, reciter: next };
}

// The picker shows the drawing without lettering. Typing changes only the full print.
export function sameDrawing(a: Portrait, b: Portrait) {
  return (
    a.voice === b.voice &&
    a.paper === b.paper &&
    a.face === b.face &&
    a.skin === b.skin &&
    a.hair === b.hair &&
    a.beard === b.beard &&
    a.glasses === b.glasses
  );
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
  crew: "M75 203 C48 170 34 126 51 92 C69 51 125 35 164 65 L172 81 Q127 72 122 99 L119 150 L98 149Z",
  parted:
    "M75 202 C30 152 32 88 76 66 Q103 45 122 54 C151 39 185 62 184 83 Q155 92 124 73 Q115 93 121 111 L117 150 L99 147Z",
  waves:
    "M75 205 C42 192 33 159 41 133 Q25 104 53 86 Q56 56 92 54 C119 28 166 66 180 42 C192 72 167 96 131 88 Q139 111 122 124 L118 151 L98 146Z",
  receding: "M75 202 Q35 150 49 103 C58 69 93 50 133 60 Q102 75 111 102 L116 148 L98 147Z",
  pixie:
    "M76 203 C59 180 33 163 44 118 L33 126 Q37 83 71 67 C111 37 162 54 181 97 Q158 93 143 79 Q151 104 124 117 L117 153 L96 143Z",
  short:
    "M74 203 C23 149 42 79 83 58 C117 40 150 58 173 48 Q186 80 144 85 C121 88 138 111 122 126 L119 151 L96 149Z",
  curls:
    "M75 203 Q50 194 49 170 Q26 163 36 139 Q17 115 39 99 Q29 76 59 68 Q59 45 89 49 Q106 26 131 43 Q153 27 166 46 Q194 45 183 73 Q180 90 147 91 Q150 113 126 124 L119 154 L97 146Z",
  swept: "M171 78 C158 120 114 122 86 166 L75 205 C22 174 24 65 101 50 Q147 40 171 78Z",
};

// The short styles sit on the face itself. Only a grown beard changes the silhouette.
function facialHair(c: CanvasRenderingContext2D, beard: Beard, face: Path2D, hair: string) {
  if (beard === "None") return;
  const stubble = beard === "Stubble";
  const light = beard === "Light";
  const grown = beard === "Full" || beard === "Long";
  const jaw = new Path2D(
    "M115 150 Q120 146 121 151 C127 175 143 188 164 190 Q179 191 184 186 L204 190 L207 233 L153 234 Q108 213 115 150Z",
  );
  const mustache = new Path2D("M166 179 Q174 164 196 164 L199 172 Q183 171 166 179Z");
  c.save();
  c.fillStyle = hair;
  if (grown) {
    c.fill(
      new Path2D(
        beard === "Long"
          ? "M115 150 Q120 146 121 151 C126 182 152 195 184 186 Q209 185 203 207 Q211 244 185 259 C130 245 111 199 115 150Z"
          : "M115 150 Q120 146 121 151 C126 182 152 195 184 186 Q205 185 202 201 Q209 233 183 234 Q110 222 115 150Z",
      ),
    );
  }
  c.clip(face);
  c.globalAlpha = stubble ? 0.14 : light ? 0.42 : 0.82;
  c.fill(mustache);
  if (beard === "Goatee") {
    c.fill(new Path2D("M161 221 Q163 190 180 191 L203 189 L205 228Z"));
  } else if (!grown && beard !== "Mustache") {
    c.fill(jaw);
    if (stubble || light) {
      // Small scattered marks follow the cut of the cheek without a shadow or a hard outer edge.
      jaw.addPath(mustache);
      c.clip(jaw);
      c.globalAlpha = stubble ? 0.28 : 0.31;
      let seed = 43;
      const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let y = 145; y < 228; y += 3) {
        for (let x = 112; x < 204; x += 3) {
          c.fillRect(x + random() * 2, y + random() * 2, 0.9, light ? 1.5 : 1);
        }
      }
    }
  }
  c.restore();
}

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
  // Keep one warm charcoal across the set. The clothes and paper carry the palette.
  const hairInk = ink(SKIN, p.skin === "Deep" ? -0.85 : -0.76);
  const highlight = ink(SKIN, p.skin === "Deep" ? -0.65 : -0.55);
  const hairShadow = ink(SKIN, -0.86);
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
  // Give the outline room to read at both ends of the skin range.
  const darkPaper = p.skin === "Deep" || p.skin === "Brown" ? 0.04 : -0.23;
  const lightPaper = p.skin === "Fair" ? 0.94 : 0.8;
  c.fillStyle = ink(ground, night ? darkPaper : lightPaper);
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
  if (look === "female Bun") cut("M76 82 C76 39 18 38 15 76 C11 122 67 121 76 82Z", hairShadow);
  if (look === "female Long")
    cut("M50 118 C39 162 63 185 30 241 Q-3 300 35 348 L133 283 L123 123Z", hairShadow);
  if (look === "female Bob") cut("M50 112 C30 170 40 222 70 240 L126 238 L123 123Z", hairShadow);
  if (look === "female Curls")
    cut(
      "M60 100 Q22 120 34 160 Q12 188 34 214 Q26 248 62 256 Q84 272 108 252 L128 236 L123 123Z",
      hairShadow,
    );
  if (look === "male Long") cut("M52 112 C32 170 38 226 72 252 L128 246 L123 123Z", hairShadow);

  if (look === "female Ponytail") {
    cut("M61 100 C-8 59 26 190 9 244 Q63 219 49 156 Q43 125 67 127Z", hairShadow);
  }
  if (look === "female Waves") {
    cut("M63 92 C14 144 70 163 27 218 Q4 253 40 290 Q34 262 75 248 Q118 224 96 150Z", hairShadow);
  }

  const complexion = skins[p.skin] ?? (night ? 0.63 : 0.48);
  const skinInk = (shade: number) => ink(SKIN, complexion - shade);
  const profile = `M76 243 C90 209 48 180 48 129 C44 47 146 29 174 83 ${faces[p.face]}`;
  cut(`${profile} Q147 230 149 264 L113 288Z`, skinInk(0));
  cut("M153 218 Q122 211 108 196 Q124 221 148 238Z", skinInk(0.14));
  cut("M184 182 L196 178 L194 183Z", dark);

  if (!female) {
    const face = new Path2D(`${profile} Q122 211 108 196 L74 171Z`);
    facialHair(c, p.beard, face, hairInk);
  }
  const covered = p.hair === "Bob" || (!female && p.hair === "Long");
  if (p.hair === "Curls") {
    cut(SHAPES.curls, hairInk);
    cut(
      "M43 121 Q50 99 67 107 Q71 79 94 90 Q112 66 136 81 Q116 77 99 103 Q78 93 74 119 Q54 111 43 121Z",
      highlight,
    );
  } else if (p.hair === "Short") {
    cut(SHAPES.short, hairInk);
    cut("M50 118 C69 50 129 92 168 57 C141 96 86 64 50 118Z", highlight);
  } else if (p.hair === "Crew") {
    cut(SHAPES.crew, hairInk);
    cut("M75 201 Q46 160 45 125 Q70 100 120 104 L117 150 L98 148Z", highlight);
  } else if (p.hair === "Parted") {
    cut(SHAPES.parted, hairInk);
    cut("M65 101 Q76 73 119 62 Q151 80 177 78 Q151 87 119 69 Q85 80 65 101Z", highlight);
  } else if (p.hair === "Waves") {
    cut(SHAPES.waves, hairInk);
    cut("M54 117 C78 42 142 103 176 58 C147 114 87 55 54 117Z", highlight);
  } else if (p.hair === "Receding") {
    cut(SHAPES.receding, hairInk);
  } else if (p.hair === "Pixie") {
    cut(SHAPES.pixie, hairInk);
  } else if (p.hair === "Shaved") {
    cut("M74 201 C25 125 56 44 144 65 Q95 65 88 139Z", skinInk(0.11));
  } else if (p.hair === "Bun" || p.hair === "Ponytail") {
    cut(SHAPES.swept, hairInk);
    cut("M44 128 Q110 124 157 68 Q141 114 44 137Z", hairShadow);
  } else if (covered) {
    cut(
      "M173 81 C147 91 131 113 132 154 Q133 207 116 240 Q80 252 43 226 C63 179 10 95 74 59 Q131 25 173 81Z",
      hairInk,
    );
    cut("M64 222 Q96 193 83 137 Q75 85 150 68 Q95 88 99 141 Q108 197 64 222Z", highlight);
  } else if (p.hair === "Long") {
    cut(SHAPES.swept, hairInk);
    cut("M165 71 Q146 90 96 104 Q135 101 165 71Z", highlight);
  }
  if (!covered) cut("M119 153 C102 121 78 146 99 170 Q105 179 117 175", skinInk(0));
  if (p.glasses) {
    // One lens seen from the side, and its arm back to the ear.
    const lens = new Path2D();
    lens.ellipse(181, 130, 13, 17, 0, 0, Math.PI * 2);
    lens.moveTo(190, 130);
    lens.ellipse(181, 130, 9, 13, 0, 0, Math.PI * 2);
    const frame = complexion < 0 ? ink("amber", 0.57) : hairShadow;
    cut(lens, frame, "evenodd");
    cut("M170 123 L105 139 L110 143 L170 129Z", frame);
  }
  // A folded collar and a second cut for the lit shoulder.
  cut("M-15 360 Q-10 282 78 241 L149 263 Q225 285 250 360Z", dark);
  cut("M-15 360 Q-6 287 77 248 Q140 295 152 360Z", ink(figure, -0.29));
  cut("M75 244 L79 219 L154 255 L163 276Z", ink(figure, 0.09));
  cut("M75 244 L163 276 L134 276Z", dark);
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
  return `${id}/portrait-v5-${parts.join("-")}${words ? `-${b64.to(words)}` : ""}.jpg`;
}

export function savedPortrait(path: string, name = "", language = ""): Portrait | null {
  const match =
    /\/portrait-v([12345])-(female|male)-([A-Za-z]+)-([A-Za-z]+)-(glasses|bare)-([A-Za-z]+)-([A-Za-z]+)-([A-Za-z]+)(?:-([\w-]+))?\.jpg$/.exec(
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
    if (version === "4" || version === "5") {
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
    hair: hair as Portrait["hair"],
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

// The dashboard accepts only the builder's own filename in this reciter's folder.
export function isPortraitPath(id: string, path: string) {
  if (path.length > 300 || !path.startsWith(`${id}/portrait-v`)) return false;
  const p = savedPortrait(path);
  if (!p || (p.voice === "female" && p.beard !== "None")) return false;
  return portraitPath(id, p) === path;
}
