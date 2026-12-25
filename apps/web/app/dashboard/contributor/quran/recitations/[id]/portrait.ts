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
export interface Portrait {
  female: boolean;
  alternate: boolean;
  beard: boolean;
  face: keyof typeof faces;
  skin: keyof typeof skins;
  paper: Paper;
  language: string;
}

export const inscription = (language: string) =>
  language === "arabic" ? "العربية" : (TRANSLATIONS[language as Translation]?.native ?? "");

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

// Coordinates are in the square of the original drawing. The picker and the file use the same plates.
export function drawPortrait(
  canvas: HTMLCanvasElement,
  { female, alternate, beard, face, skin, paper, language }: Portrait,
) {
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("Could not open the picture.");
  const scale = canvas.width / 360;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  const [figure, ground, sound] = papers[paper];
  const dark = ink(figure, -0.54);
  const cut = (path: Path2D | string, color: string) => {
    const shape = typeof path === "string" ? new Path2D(path) : path;
    c.shadowOffsetX = -scale;
    c.shadowOffsetY = scale;
    c.shadowBlur = scale * 1.6;
    c.shadowColor = `${designTokens.color["ink-1"].light}60`;
    c.fillStyle = color;
    c.fill(shape);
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

  if (female) {
    if (alternate) cut("M71 91 C25 74 8 138 43 152 C76 163 89 127 71 91Z", dark);
    else cut("M50 118 C39 162 63 185 30 241 Q-3 300 35 348 L133 283 L123 123Z", dark);
  }
  const complexion = skins[skin];
  const skinInk = (shade: number) =>
    complexion === null ? ink(figure, 0.16 - shade) : ink(SKIN, complexion - shade);
  cut(
    `M76 243 C90 209 48 180 48 129 C44 47 146 29 174 83 ${faces[face]} Q147 230 149 264 L113 288Z`,
    skinInk(0),
  );
  cut("M153 218 Q122 211 108 196 Q124 221 148 238Z", skinInk(0.14));
  cut("M184 182 L198 177 Q196 180 190 182Z", dark);
  if (female) {
    if (alternate)
      cut(
        "M167 73 C174 102 142 135 116 145 L90 161 L74 203 C25 159 32 41 135 55 Q155 58 167 73Z",
        ink(figure, -0.28),
      );
    else
      cut(
        "M167 73 C174 102 142 135 116 145 L90 161 Q94 202 77 230 C61 257 20 262 24 318 C2 258 62 238 48 166 C21 57 119 29 167 73Z",
        ink(figure, -0.28),
      );
    cut("M164 71 Q156 104 109 126 Q145 100 149 62Z", ink(figure, -0.39));
    if (alternate) cut("M44 128 Q110 124 157 68 Q141 114 44 137Z", dark);
  } else {
    cut(
      alternate
        ? "M77 209 Q57 201 52 171 Q30 163 42 138 Q23 112 48 97 Q40 73 73 68 Q77 44 104 52 Q126 34 148 52 Q179 43 181 71 Q175 93 137 98 Q145 117 122 126 L119 150 L102 146Z"
        : "M77 209 Q35 158 44 110 Q54 58 113 54 L143 48 L139 53 Q165 48 173 58 L176 55 Q186 74 173 81 Q132 87 139 111 Q141 118 129 130 L125 150 L102 144 Q111 174 77 209Z",
      ink(figure, -0.27),
    );
    if (beard)
      cut(
        "M114 146 C133 186 158 202 186 191 Q202 188 201 202 Q209 225 179 236 Q111 217 114 146Z",
        ink(figure, -0.33),
      );
  }
  cut("M119 153 C102 121 78 146 99 170 Q105 179 117 175", skinInk(0));
  cut("M19 360 Q25 298 75 245 L80 221 L154 259 L157 279 Q190 319 204 360Z", ink(figure, -0.26));
  cut("M75 245 L80 221 L154 259 L157 293Z", ink(figure, -0.13));
  if (female && !alternate)
    cut(
      "M55 172 C83 244 23 257 33 345 C45 267 112 272 92 189 Q86 234 70 245 Q85 209 55 172Z",
      ink(figure, -0.36),
    );

  const label = inscription(language);
  if (label) {
    c.fillStyle = dark;
    c.textAlign = "right";
    // Persian, Urdu and Arabic take the naskh face: the system's own set them thin and slanted.
    const rtl = language === "arabic" || TRANSLATIONS[language as Translation]?.dir === "rtl";
    c.direction = rtl ? "rtl" : "ltr";
    const face = rtl ? designTokens.face.naskh : designTokens.face.interface;
    c.font = `800 ${designTokens.type["page-title"].size}px ${face.stack}`;
    c.fillText(label, 338, 51, 143);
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

// The version keeps a revised drawing from reusing a cached file.
export function portraitPath(id: string, p: Portrait) {
  const hair = p.alternate ? "2" : "1";
  return `${id}/portrait-v1-${p.female ? "female" : "male"}-${hair}-${p.beard ? "beard" : "bare"}-${p.face}-${p.skin}-${p.paper}-${p.language || "plain"}.jpg`;
}

export function savedPortrait(path: string): Portrait | null {
  const match =
    /\/portrait-v1-(female|male)-(1|2)-(beard|bare)-([A-Za-z]+)-([A-Za-z]+)-([A-Za-z]+)-([a-z]+)\.jpg$/.exec(
      path,
    );
  if (!match) return null;
  const [, gender, hair, beard, face, skin, paper, label] = match;
  if (
    !face ||
    !skin ||
    !paper ||
    !label ||
    !Object.hasOwn(faces, face) ||
    !Object.hasOwn(skins, skin) ||
    !Object.hasOwn(papers, paper)
  )
    return null;
  return {
    female: gender === "female",
    alternate: hair === "2",
    beard: beard === "beard",
    face: face as keyof typeof faces,
    skin: skin as keyof typeof skins,
    paper: paper as Paper,
    language: label === "plain" ? "" : label,
  };
}
