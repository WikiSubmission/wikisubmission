// Draws the icon set in packages/ui/assets/favicon from the mark (packages/ui/assets/logo.png), the
// mark for dark grounds (logo-dark.png) from the same drawing, the iOS app's icon and mark in
// its asset catalog, that icon as logo-bg.png, and the Android app's launcher icon. Run with `pnpm icons` after the mark changes;
// the files it writes are the only copies, and the layout, the manifest and the app read them.
//
// The mark is a pencil drawing on transparent ground. The tab icons stay transparent, as the
// browser draws them on its own chrome. The filled icons (the touch icon, which a home screen and
// a browser's notifications show, and Android's launcher icons, which it may mask) are the iOS
// app's icon: the mark for dark grounds on the page's dark tone, black, so the site and the app
// are one icon wherever either stands.
// The small icons take more contrast so the drawing survives 16 and 32 pixels.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
// Next optimizes images with sharp, so the web app already depends on it; borrowing that copy
// keeps one version in the lockfile instead of pinning a second at the root.
const sharp = createRequire(join(repo, "apps/web/package.json"))("sharp");
const out = join(repo, "packages/ui/assets/favicon");
const tokens = JSON.parse(readFileSync(join(repo, "packages/tokens/tokens.json"), "utf8"));
const ground = tokens.color.page.dark;

const mark = (await sharp(join(repo, "packages/ui/assets/logo.png")).trim().toBuffer()).buffer;

/** The mark centered, `pad` of the size clear on each side, on the ground when `filled`. */
async function icon(size, pad, filled, source = mark, fill = ground) {
  const inner = Math.round(size * (1 - 2 * pad));
  let drawing = sharp(Buffer.from(source)).resize(inner, inner, {
    fit: "contain",
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  });
  // Under 64 pixels the pencil's grays run together; darker lines keep the tree and the crescent.
  if (size < 64) drawing = drawing.linear(1.6, -60).sharpen();
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: filled ? fill : { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: await drawing.png().toBuffer(), gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** An ICO of PNG entries, which every current browser reads. */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(png.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.png)]);
}

const files = {
  "favicon-16x16.png": [16, 0.02],
  "favicon-32x32.png": [32, 0.04],
  "favicon-48x48.png": [48, 0.06],
};

const drawn = {};
for (const [name, [size, pad]] of Object.entries(files)) {
  drawn[size] = await icon(size, pad, false);
  writeFileSync(join(out, name), drawn[size]);
  console.log(`icons: ${name}`);
}
writeFileSync(
  join(out, "favicon.ico"),
  ico([16, 32, 48].map((size) => ({ size, png: drawn[size] }))),
);
console.log("icons: favicon.ico");

// The mark for dark grounds. Recoloring the pencil in light turns the moon into its own negative,
// since its pale stone is blank paper and vanishes on black, and lets the solid trunk glare. So
// the moon is drawn lit, the drawing itself on a pale ground as the light mark has it, and the
// tree in light strokes that keep the pencil's grain. The crescent is two circles, both fitted from the drawing: the outer edge,
// and the clean white curve that is its inner edge, which the trunk stands in front of.
function fitCircle(points) {
  const sum = { x: 0, y: 0, xx: 0, yy: 0, xy: 0, xz: 0, yz: 0, z: 0 };
  for (const [x, y] of points) {
    const z = x * x + y * y;
    sum.x += x;
    sum.y += y;
    sum.xx += x * x;
    sum.yy += y * y;
    sum.xy += x * y;
    sum.xz += x * z;
    sum.yz += y * z;
    sum.z += z;
  }
  // Kasa's algebraic fit: x² + y² = a·x + b·y + c, solved by elimination.
  const m = [
    [sum.xx, sum.xy, sum.x, sum.xz],
    [sum.xy, sum.yy, sum.y, sum.yz],
    [sum.x, sum.y, points.length, sum.z],
  ];
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let k = i + 1; k < 3; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k;
    [m[i], m[p]] = [m[p], m[i]];
    for (let k = 0; k < 3; k++) {
      if (k === i) continue;
      const f = m[k][i] / m[i][i];
      for (let j = i; j < 4; j++) m[k][j] -= f * m[i][j];
    }
  }
  const cx = m[0][3] / m[0][0] / 2;
  const cy = m[1][3] / m[1][1] / 2;
  return { cx, cy, r: Math.sqrt(m[2][3] / m[2][2] + cx * cx + cy * cy) };
}

/** A circle through the points, refitted on those near it so stray strokes drop out. */
function robustCircle(points, tolerances) {
  let circle = fitCircle(points);
  for (const tolerance of tolerances) {
    const near = points.filter(
      ([x, y]) => Math.abs(Math.hypot(x - circle.cx, y - circle.cy) - circle.r) < tolerance,
    );
    circle = fitCircle(near);
  }
  return circle;
}

const smooth = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

async function darkMark() {
  const { data, info } = await sharp(join(repo, "packages/ui/assets/logo.png"))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const ink = (x, y) => {
    const [px, py] = [Math.round(x), Math.round(y)];
    return px < 0 || py < 0 || px >= width || py >= height
      ? 0
      : data[(py * width + px) * 4 + 3] / 255;
  };
  // The outer edge: the first stroke from the left on each row and from the foot on each column.
  const edge = [];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x++)
      if (ink(x, y) > 0.3) {
        edge.push([x, y]);
        break;
      }
  }
  for (let x = 0; x < width; x += 2) {
    for (let y = height - 1; y >= 0; y--)
      if (ink(x, y) > 0.3) {
        edge.push([x, y]);
        break;
      }
  }
  const outer = robustCircle(edge, [12, 12, 12, 12]);
  // The inner edge: inward from the outer edge, past the band, the first three clear pixels.
  const curve = [];
  for (let degree = 0; degree < 360; degree += 0.5) {
    const ux = Math.cos((degree * Math.PI) / 180);
    const uy = Math.sin((degree * Math.PI) / 180);
    const at = (r) => ink(outer.cx + ux * r, outer.cy + uy * r);
    if (at(outer.r - 3) < 0.2 && at(outer.r - 6) < 0.2) continue;
    let clear = 0;
    for (let r = outer.r - 12; r > 0; r--) {
      if (at(r) >= 0.06) {
        clear = 0;
        continue;
      }
      if (++clear === 3) {
        curve.push([outer.cx + ux * (r + 1), outer.cy + uy * (r + 1)]);
        break;
      }
    }
  }
  const inner = robustCircle(curve, [15, 15, 15, 15, 6, 6, 6, 6]);

  const paper = 0.78; // the lit moon, a step under the tree so the tree leads
  const pencil = 0.12; // the drawing's strokes on it
  // The tree's strokes on the dark carry the pencil's own grain: the drawing is black with its
  // tone in the alpha, but within a stroke the graphite still varies a little in gray, the bark's
  // streaks and the thin branches' lighter pressure. Dense graphite turns bright and the lighter
  // graphite a step dimmer, squared so the range reads, which keeps the trunk a drawing rather
  // than a flat silhouette.
  const branchOf = (gray) => {
    const grain = Math.min(1, Math.max(0, (1 - gray - 0.75) / 0.25));
    return 0.5 + 0.48 * grain * grain;
  };
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const a = data[i * 4 + 3] / 255;
      const gray = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
      const branch = branchOf(gray);
      // Inside the crescent, feathered a pixel at the outer edge and four where the trunk meets it.
      const moon =
        smooth(-1, 1, outer.r - Math.hypot(x - outer.cx, y - outer.cy)) *
        smooth(-4, 4, Math.hypot(x - inner.cx, y - inner.cy) - inner.r);
      const tree = a ** 0.9 * 0.92 * (1 - moon);
      const lit = paper * (1 - a) + pencil * a;
      const alpha = tree + moon * (1 - tree);
      const tone = alpha > 0 ? (branch * tree + lit * moon * (1 - tree)) / alpha : 0;
      const value = Math.round(tone * 255);
      pixels[i * 4] = value;
      pixels[i * 4 + 1] = value;
      pixels[i * 4 + 2] = Math.min(255, value + 3);
      pixels[i * 4 + 3] = Math.round(alpha * 255);
    }
  }
  await sharp(pixels, { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(join(repo, "packages/ui/assets/logo-dark.png"));
  console.log("icons: logo-dark.png");
}
await darkMark();

// The iOS app: one 1024 icon, which Xcode scales, opaque as the App Store requires, the mark for
// dark grounds on the page's black; and the mark itself for the welcome, light and dark.
const darkMarkDrawing = (
  await sharp(join(repo, "packages/ui/assets/logo-dark.png")).trim().toBuffer()
).buffer;

// The filled icons, as the app's: the mark for dark grounds on black, opaque.
const filled = {
  "apple-touch-icon.png": [180, 0.14],
  // Android's launcher may mask these to a circle; the mark sits inside its safe zone.
  "android-chrome-192x192.png": [192, 0.14],
  "android-chrome-512x512.png": [512, 0.14],
};
for (const [name, [size, pad]] of Object.entries(filled)) {
  const png = await sharp(await icon(size, pad, true, darkMarkDrawing))
    .removeAlpha()
    .png()
    .toBuffer();
  writeFileSync(join(out, name), png);
  console.log(`icons: ${name}`);
}
const assets = join(repo, "apps/ios/WikiSubmission/Assets.xcassets");
const json = (dir, body) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "Contents.json"),
    `${JSON.stringify({ ...body, info: { author: "xcode", version: 1 } }, null, 2)}\n`,
  );
};
json(assets, {});
const appIcon = join(assets, "AppIcon.appiconset");
json(appIcon, {
  images: [{ filename: "icon-1024.png", idiom: "universal", platform: "ios", size: "1024x1024" }],
});
writeFileSync(
  join(appIcon, "icon-1024.png"),
  await sharp(await icon(1024, 0.14, true, darkMarkDrawing))
    .removeAlpha()
    .png()
    .toBuffer(),
);
console.log("icons: AppIcon.appiconset");
// The app's icon as a file of its own, for wherever the mark stands on its ground (a profile
// picture, a listing, a press kit).
writeFileSync(
  join(repo, "packages/ui/assets/logo-bg.png"),
  readFileSync(join(appIcon, "icon-1024.png")),
);
console.log("icons: logo-bg.png");
const markSet = join(assets, "Mark.imageset");
json(markSet, {
  images: [
    { filename: "mark.png", idiom: "universal" },
    {
      appearances: [{ appearance: "luminosity", value: "dark" }],
      filename: "mark-dark.png",
      idiom: "universal",
    },
  ],
});
for (const [file, source] of [
  ["mark.png", "logo.png"],
  ["mark-dark.png", "logo-dark.png"],
]) {
  const png = await sharp(join(repo, "packages/ui/assets", source))
    .trim()
    .resize(288, 288, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
  writeFileSync(join(markSet, file), png);
}
console.log("icons: Mark.imageset");

// Google's mark for the app's Continue with Google, the same one-color glyph the site draws
// (`siGoogle` in packages/ui/src/brand.tsx), as a vector the button tints.
const icons = await import(
  createRequire(join(repo, "packages/ui/package.json")).resolve("simple-icons")
);
const { siGoogle } = icons.default ?? icons;
const googleSet = join(assets, "Google.imageset");
json(googleSet, {
  images: [{ filename: "google.svg", idiom: "universal" }],
  properties: { "preserves-vector-representation": true, "template-rendering-intent": "template" },
});
writeFileSync(
  join(googleSet, "google.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><title>Google</title><path d="${siGoogle.path}"/></svg>\n`,
);
console.log("icons: Google.imageset");

// The Android app: an adaptive icon, which the launcher masks to its own shape, so the mark for
// dark grounds stands on a clear layer inside the safe zone (the middle 66 of 108) and the page's
// dark tone is a layer of its own beneath it. Every Android the app runs on takes the adaptive
// form, so there is one density, the largest, which the system scales down.
const android = join(repo, "apps/android/app/src/main/res/mipmap-xxxhdpi");
mkdirSync(android, { recursive: true });
writeFileSync(
  join(android, "ic_launcher_foreground.png"),
  await icon(432, 0.27, false, darkMarkDrawing),
);
writeFileSync(
  join(android, "ic_launcher_background.png"),
  await sharp({ create: { width: 432, height: 432, channels: 3, background: ground } })
    .png({ compressionLevel: 9 })
    .toBuffer(),
);
console.log("icons: the Android launcher icon");
