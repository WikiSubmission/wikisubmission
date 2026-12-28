// Pure generator: tokens.json in, CSS, Swift and Kotlin text out. build.mjs writes the files;
// check.mjs compares them so a stale generated file fails the build.
const rem = (px) => `${px / 16}rem`;
const camel = (s) => s.replace(/-(\w)/g, (_, c) => c.toUpperCase()).replace(/^(\d)/, "n$1");
/** A group's values without its `note`, which is prose for people, not a token. */
const values = (group) => Object.entries(group ?? {}).filter(([k]) => k !== "note");

const parseColor = (s) => {
  if (s.startsWith("#")) {
    const n = Number.parseInt(s.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  const [r, g, b, a = 1] = m[1].split(",").map((x) => Number.parseFloat(x));
  return [r, g, b, a];
};
const swColor = (s) => {
  const [r, g, b, a] = parseColor(s);
  return `(${(r / 255).toFixed(4)}, ${(g / 255).toFixed(4)}, ${(b / 255).toFixed(4)}, ${a})`;
};
const WEIGHT = { 400: ".regular", 500: ".medium", 600: ".semibold", 700: ".bold" };
const design = (face) =>
  face === "instrument" ? ".monospaced" : face === "interface" ? ".default" : ".serif";

/**
 * Throws on a manifest the generators would turn into a quiet mistake: a role naming a face that
 * does not exist builds `var(--font-voise)` and falls back to the browser's font, a role below its
 * face's floor ships unreadable type, and a rename pointing at a removed name only fails the iOS
 * app's build. Every message names the key.
 */
export function validate(t) {
  const fail = (message) => {
    throw new Error(`tokens.json: ${message}`);
  };
  const number = (v, key) => {
    if (typeof v !== "number" || Number.isNaN(v)) fail(`${key} is not a number`);
  };
  for (const g of [
    "color",
    "face",
    "type",
    "space",
    "radius",
    "icon",
    "screen",
    "motion",
    "section-y",
    "material",
    "focus",
    "breakpoint",
    "layer",
  ])
    if (!t[g] || typeof t[g] !== "object") fail(`the ${g} group is missing`);
  number(t.hairline, "hairline");
  for (const [k, v] of Object.entries(t.color))
    for (const mode of ["light", "dark"])
      if (!/^#[0-9a-f]{6}$|^rgba?\([^)]+\)$/i.test(v?.[mode] ?? ""))
        fail(`color.${k}.${mode} is not a six digit hex or an rgb color`);
  for (const [k, v] of Object.entries(t.type)) {
    const face = t.face[v.face];
    if (!face) fail(`type.${k}.face names no face: ${v.face}`);
    for (const f of ["size", "lineHeight", "weight", "tracking"]) number(v[f], `type.${k}.${f}`);
    if (!WEIGHT[v.weight]) fail(`type.${k}.weight ${v.weight} is not 400, 500, 600 or 700`);
    if (!v.textStyle) fail(`type.${k} names no textStyle`);
    if (v.style !== undefined && v.style !== "italic") fail(`type.${k}.style is not italic`);
    if (v.phone !== undefined && !t.type[v.phone])
      fail(`type.${k}.phone names no role: ${v.phone}`);
    number(face.floor, `face.${v.face}.floor`);
    // Small badges have their own floor; other interface text stays at the face's floor.
    const floor = k === "badge" && v.face === "interface" ? 11 : face.floor;
    if (v.size < floor)
      fail(`type.${k} is ${v.size}, below the ${v.face} face's floor of ${floor}`);
  }
  for (const g of ["space", "radius", "icon", "screen"])
    for (const [k, v] of values(t[g])) number(v, `${g}.${k}`);
  for (const [k, v] of values(t.motion.duration)) number(v.ms, `motion.duration.${k}.ms`);
  for (const [k, v] of values(t.motion.curve))
    if (!Array.isArray(v) || v.length !== 4 || v.some((n) => typeof n !== "number"))
      fail(`motion.curve.${k} is not four numbers`);
  for (const f of ["scale", "scale-web", "card-hover", "card-press", "opacity", "ms"])
    number(t.motion.press?.[f], `motion.press.${f}`);
  for (const k of ["press", "release", "light"]) {
    const v = t.motion.spring?.[k];
    number(v?.duration, `motion.spring.${k}.duration`);
    number(v?.bounce, `motion.spring.${k}.bounce`);
    if (!(v.duration > 0)) fail(`motion.spring.${k}.duration is not above 0`);
    if (!(v.bounce >= 0 && v.bounce < 1))
      fail(`motion.spring.${k}.bounce is not from 0 to under 1`);
  }
  // Quran Study's own look: colors and roles held to the same rules as the shared ones.
  if (!t.study || typeof t.study !== "object") fail("the study group is missing");
  for (const [k, v] of Object.entries(t.study.color ?? {}))
    for (const mode of ["light", "dark"])
      if (!/^#[0-9a-f]{6}$|^rgba?\([^)]+\)$/i.test(v?.[mode] ?? ""))
        fail(`study.color.${k}.${mode} is not a six digit hex or an rgb color`);
  for (const [k, v] of Object.entries(t.study.type ?? {})) {
    const face = t.face[v.face];
    if (!face) fail(`study.type.${k}.face names no face: ${v.face}`);
    for (const f of ["size", "lineHeight", "weight", "tracking"])
      number(v[f], `study.type.${k}.${f}`);
    if (!WEIGHT[v.weight]) fail(`study.type.${k}.weight ${v.weight} is not 400, 500, 600 or 700`);
    if (!v.textStyle) fail(`study.type.${k} names no textStyle`);
    if (v.style !== undefined && v.style !== "italic") fail(`study.type.${k}.style is not italic`);
    if (v.size < face.floor)
      fail(`study.type.${k} is ${v.size}, below the ${v.face} face's floor of ${face.floor}`);
  }
  for (const [k, v] of values(t.study.radius)) number(v, `study.radius.${k}`);
  number(t.motion.enter?.rise, "motion.enter.rise");
  for (const f of ["share", "speed"]) number(t.motion.pull?.[f], `motion.pull.${f}`);
  for (const [k, v] of values(t["section-y"]))
    for (const f of ["min", "fluid", "max"]) number(v?.[f], `section-y.${k}.${f}`);
  for (const f of ["blur", "saturate", "sheen-depth", "bar-blur", "bar-saturate"])
    number(t.material[f], `material.${f}`);
  number(t.face.naskh?.scale, "face.naskh.scale");
  for (const f of ["width", "offset"]) number(t.focus[f], `focus.${f}`);
  for (const f of ["md", "lg"]) number(t.breakpoint[f], `breakpoint.${f}`);
  for (const [k, v] of values(t.layer))
    if (!Number.isInteger(v)) fail(`layer.${k} is not a whole number`);
}

/**
 * A spring as a CSS easing: the damped oscillator Apple's `spring(duration:bounce:)` names, run
 * from rest to its target until it settles, sampled into `linear()`. Returns the settled time in
 * milliseconds, since a bouncing spring outlasts its perceptual duration.
 */
export function springEasing({ duration, bounce }) {
  const omega = (2 * Math.PI) / duration;
  const zeta = 1 - bounce;
  const at = (s) => {
    if (zeta >= 1) return 1 - Math.exp(-omega * s) * (1 + omega * s);
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    return (
      1 -
      Math.exp(-zeta * omega * s) * (Math.cos(wd * s) + ((zeta * omega) / wd) * Math.sin(wd * s))
    );
  };
  // Settled once the envelope is within a thousandth of the target; without a bounce the envelope
  // is (1 + wt)e^(-wt), which reaches it near wt = 9.23.
  const settle = zeta >= 1 ? 9.23 / omega : Math.log(1000) / (zeta * omega);
  const steps = 40;
  const points = Array.from({ length: steps + 1 }, (_, i) =>
    i === steps ? 1 : Number(at((settle * i) / steps).toFixed(3)),
  );
  return { ms: Math.round(settle * 1000), easing: `linear(${points.join(", ")})` };
}

export function generateCss(t) {
  validate(t);
  const css = [];
  css.push("/* GENERATED from tokens.json. Do not edit. */");
  // The light inside a pressed control, registered so it can ease in and out like the glass does.
  css.push("@property --press-light { syntax: '<number>'; inherits: false; initial-value: 0; }");
  const colorBlock = (mode) =>
    Object.entries(t.color).map(([k, v]) => `  --color-${k}: ${v[mode]};`);
  // Follow the system when no choice is set, with light as the fallback.
  css.push(":root {", ...colorBlock("light"), "}");
  css.push(
    "@media (prefers-color-scheme: dark) {",
    ":root:not([data-theme]) {",
    ...colorBlock("dark"),
    "}",
    "}",
  );
  css.push(":root[data-theme='dark'] {", ...colorBlock("dark"), "}");
  // A region that keeps the dark appearance whatever the page's is, such as a picture of the
  // site on a device. The colors are custom properties, so they inherit into the region.
  css.push(".appearance-dark {", ...colorBlock("dark"), "}");
  // The focus ring's geometry sits on :root once, for a clipped panel to read and draw its ring
  // inside its edge.
  css.push(
    ":root {",
    `  --focus-width: ${t.focus.width}px;`,
    `  --focus-offset: ${t.focus.offset}px;`,
    "}",
  );
  // The colors are theme values in their light form, so a utility reads `var(--color-*)` and the
  // blocks above switch it. Never `--color-x: var(--color-x)`: that is a cycle wherever the
  // unlayered blocks do not reach (a layered import, a shadow root), and every color goes invalid.
  css.push("@theme {");
  for (const [k, v] of Object.entries(t.color)) css.push(`  --color-${k}: ${v.light};`);
  css.push("}");
  css.push("@theme inline {");
  for (const [k, v] of values(t.breakpoint)) css.push(`  --breakpoint-${k}: ${rem(v)};`);
  // Tailwind's z-index namespace, so `z-sheet` is a utility and a stylesheet reads the same name.
  for (const [k, v] of values(t.layer)) css.push(`  --z-index-${k}: ${v};`);
  // A face the site loads comes first, by the variable that holds it, over the system's.
  for (const [k, v] of Object.entries(t.face)) {
    const loaded = v.loaded ? `var(${v.loaded}, ${v.stack.split(",")[0]}), ` : "";
    css.push(`  --font-${k}: ${loaded}${v.stack};`);
  }
  for (const [k, v] of Object.entries(t.type)) {
    css.push(`  --text-${k}: ${rem(v.size)};`);
    css.push(`  --text-${k}--line-height: ${rem(v.lineHeight)};`);
    css.push(`  --text-${k}--font-weight: ${v.weight};`);
    css.push(`  --text-${k}--letter-spacing: ${v.tracking / 16}em;`);
    css.push(`  --text-${k}--font-family: var(--font-${v.face});`);
  }
  for (const [k, v] of values(t.space)) css.push(`  --spacing-${k}: ${rem(v)};`);
  for (const [k, v] of values(t["section-y"]))
    css.push(`  --spacing-section-${k}: clamp(${rem(v.min)}, ${v.fluid}vw, ${rem(v.max)});`);
  for (const [k, v] of values(t.radius)) css.push(`  --radius-${k}: ${rem(v)};`);
  css.push(`  --spacing-hairline: ${t.hairline}px;`);
  for (const [k, v] of values(t.icon)) css.push(`  --spacing-icon-${k}: ${rem(v)};`);
  for (const [k, v] of values(t.figure)) css.push(`  --spacing-figure-${k}: ${rem(v)};`);

  for (const [k, v] of values(t.screen)) css.push(`  --container-${k}: ${rem(v)};`);
  // A ratio is two whole numbers, so `aspect-tile` reads as the manifest wrote it.
  for (const [k, v] of values(t.aspect)) css.push(`  --aspect-${k}: ${v[0]} / ${v[1]};`);
  for (const [k, v] of values(t.motion.duration)) css.push(`  --duration-${k}: ${v.ms}ms;`);
  for (const [k, v] of values(t.motion.curve))
    css.push(`  --ease-${k}: cubic-bezier(${v.join(", ")});`);
  // A spring is an easing and the time it takes to settle: `ease-spring-release` with
  // `duration-spring-release`.
  for (const [k, v] of values(t.motion.spring)) {
    const { ms, easing } = springEasing(v);
    css.push(`  --ease-spring-${k}: ${easing};`);
    css.push(`  --duration-spring-${k}: ${ms}ms;`);
  }
  css.push(`  --duration-press: ${t.motion.press.ms}ms;`);
  for (const [k, v] of values(t.opacity)) css.push(`  --opacity-${k}: ${v};`);
  css.push(`  --spacing-sheen-depth: ${t.material["sheen-depth"]}px;`);
  // The room a card's lift takes beyond its top and its foot, which a row that scrolls keeps so
  // the lift is not cut off at its edges.
  const lift = t.material["card-lift-y"];
  const spread = t.material["card-lift-blur"];
  css.push(`  --spacing-card-lift-above: ${Math.max(0, spread - lift)}px;`);
  css.push(`  --spacing-card-lift-below: ${spread + lift}px;`);
  css.push("}");

  css.push("@layer utilities {");
  // A role is one class: face, size, leading, weight, tracking, and how its lines break (headings
  // balance, everything else avoids an orphan). `text-wrap-style` leaves a nowrap or truncate alone.
  // The rule has no specificity, so a utility beside it (a weight, a wrap, italic) always wins.
  const metrics = (v) => {
    const fs = v.style ? ` font-style: ${v.style};` : "";
    return `font-family: var(--font-${v.face}); font-size: ${rem(v.size)}; line-height: ${rem(v.lineHeight)}; font-weight: ${v.weight}; letter-spacing: ${v.tracking / 16}em;${fs}`;
  };
  for (const [k, v] of Object.entries(t.type))
    css.push(`  :where(.text-${k}) { ${metrics(v)} text-wrap-style: ${v.wrap ?? "pretty"}; }`);
  // Persian and Urdu, whatever the role, in a Naskh face a step over the role's size, upright, as
  // the app sets them: the language tag alone let the system choose a slanted Nastaliq that read
  // small. Matched by the language the text is in, so a passage wrapped in `lang="fa"` takes it
  // as a line tagged so does. The Arabic role keeps its own face.
  const naskh = t.face.naskh;
  for (const [k, v] of Object.entries(t.type))
    if (v.face !== "arabic")
      css.push(
        `  :where(.text-${k}):is(:lang(fa), :lang(ur)) { font-family: var(--font-naskh); font-size: ${rem(v.size * naskh.scale)}; line-height: ${rem(v.lineHeight * naskh.scale)}; letter-spacing: 0; font-style: normal; }`,
      );
  // Text that grows as it is read (a streamed answer) wraps plainly, so no word already read moves.
  css.push("  .wrap-plain { text-wrap-style: auto; }");
  // A role that grows with the screen takes a smaller role's metrics below the narrow breakpoint,
  // so a page title is one role and never a pair of breakpoint classes.
  css.push(`  @media (width < ${rem(t.breakpoint.md)}) {`);
  for (const [k, v] of Object.entries(t.type))
    if (v.phone) css.push(`    .text-${k} { ${metrics(t.type[v.phone])} }`);
  css.push("  }");
  // One press gesture, as liquid glass: the control grows on the press spring and lights from
  // within beneath the pointer, then settles back on the release spring with a small overshoot.
  // Hover is color only (hover-wash) and a faint light. The touch scale is the iOS app's.
  const press = t.motion.press;
  const spring = (k) => `var(--duration-spring-${k}) var(--ease-spring-${k})`;
  const colors =
    "color var(--duration-fast), background-color var(--duration-fast), border-color var(--duration-fast)";
  const moves = (move, glow) =>
    `transform ${spring(move)}, --press-light ${spring(glow)}, ${colors}`;
  css.push(`  .press { transition: ${moves("release", "light")}; }`);
  // Hover before the press, so a press under the pointer takes the press's full light.
  css.push("  @media (hover: hover) { .press:hover { --press-light: 0.35; } }");
  css.push(
    `  .press:active { --press-light: 1; transform: scale(${press["scale-web"]}); transition: ${moves("press", "press")}; }`,
  );
  css.push(
    "  @media (prefers-reduced-motion: reduce) { .press, .press:active { transform: none; } }",
  );
  // A card that opens something swells as drawn glass does, on the same springs and by less. It is
  // the `scale` property, so a card's own transform stands. A control of its own pressed on the
  // card answers alone. Under the pointer it is lit as a control is. A card held to read
  // (`swell-within`: a verse's) keeps its words still, and the glass behind them (`swell-glass`)
  // does the same for it. The picture of a card that swells takes the light over it.
  const swells = (move) => `scale ${spring(move)}, --press-light ${spring(move)}, ${colors}`;
  css.push(`  .swell, .swell-glass { transition: ${swells("release")}; }`);
  // The swell a card keeps while something holds it (a verse chosen, or recited).
  css.push(`  .swell-glass { --swell-held: ${press["card-hover"]}; }`);
  const lit = ":is(.swell, .swell-within)";
  const pictures = ":is(.artwork, .artwork-edge)::after";
  css.push(
    `  ${pictures} { transition: --press-light ${spring("release")}; }`,
    `  @media (hover: hover) { .swell:hover { --press-light: 0.35; scale: ${press["card-hover"]}; } .swell-within:hover > .swell-glass { --press-light: 0.35; scale: ${press["card-hover"]}; } ${lit}:hover ${pictures} { --press-light: 0.35; } }`,
  );
  const alone =
    ":active:not(:has(:is(.press, .choice, .bar-float, .glass-float, .glass-prominent, .glass-tinted):active))";
  css.push(
    `  .swell${alone}, .swell-within${alone} > .swell-glass { --press-light: 0.5; scale: ${press["card-press"]}; transition: ${swells("press")}; }`,
    `  ${lit}${alone} ${pictures} { --press-light: 0.5; }`,
  );
  css.push(
    "  @media (prefers-reduced-motion: reduce) { .swell, .swell:hover, .swell:active, .swell-glass { scale: none !important; } }",
  );
  css.push(
    "  @media (hover: hover) { .hover-wash:hover { background-color: var(--color-hover); } }",
  );
  // Named durations as utilities: Tailwind has no theme namespace for them.
  for (const [k] of values(t.motion.duration))
    css.push(`  .duration-${k} { transition-duration: var(--duration-${k}); }`);
  css.push("  .duration-press { transition-duration: var(--duration-press); }");
  // Entrances and reveals. Fade and a small rise on the settle curve; Reduce Motion removes them.
  const rise = t.motion.enter.rise;
  css.push(
    `  @keyframes ws-enter { from { opacity: 0; transform: translateY(${rise}px); } to { opacity: 1; transform: none; } }`,
  );
  css.push("  @keyframes ws-fade { from { opacity: 0; } to { opacity: 1; } }");
  css.push("  .enter { animation: ws-enter var(--duration-page) var(--ease-settle) both; }");
  // A reveal waits hidden only once the page has hydrated and the section is below the screen
  // (`Reveal` sets `data-reveal`), then takes its entrance once, the moment any of it is in view.
  // Without the script nothing is ever hidden. It is not tied to the scroll's position: a scroll
  // flung past a section left a position-driven fade stopped part of the way.
  css.push("  .reveal[data-reveal='waiting'] { opacity: 0; }");
  css.push(
    "  .reveal[data-reveal='shown'] { animation: ws-enter var(--duration-page) var(--ease-settle) both; }",
  );
  css.push(
    "  @media (prefers-reduced-motion: reduce) { .enter { animation: none; } .reveal[data-reveal] { animation: none; opacity: 1; } }",
  );
  // Focus is an accent outline set off the control, on keyboard focus only. The gap is what lets it
  // read on an accent fill (a primary button, a switch that is on), where a flush line would not.
  css.push(
    "  .focus-ring:focus-visible { outline: var(--focus-width) solid var(--color-accent); outline-offset: var(--focus-offset); }",
  );
  // The liquid glass edge: a specular rim where light catches the top and bottom of the pane and a
  // shade at its sides, as the Liquid Glass material lights its outline. Every line is inset, so
  // nothing falls outside the shape (no drop shadow), and on a capsule the rim thins toward its
  // ends as the curve turns away from the light.
  const edge = [
    "inset 0 1px 0 var(--color-glass-rim)",
    "inset 0 -1px 0 var(--color-glass-rim)",
    "inset 1px 0 0 var(--color-glass-shade)",
    "inset -1px 0 0 var(--color-glass-shade)",
    // The diffuse light just inside the rim, as the material glows near its lit edges.
    "inset 0 6px 10px -8px var(--color-glass-rim)",
    "inset 0 -6px 10px -8px var(--color-glass-rim)",
  ].join(", ");
  // A control's glass also darkens just inside its foot, as a lens does, so it reads as glass on a
  // light page where the white rim alone is lost; in dark the rim carries it and this is clear.
  const depth = [
    "inset 0 -1px 0 var(--color-glass-depth)",
    "inset 0 -10px 14px -10px var(--color-glass-depth)",
  ].join(", ");
  const controlEdge = `${edge}, ${depth}`;
  css.push(`  .glass-edge { box-shadow: ${controlEdge}; }`);
  // The light a press raises inside the glass, beneath the pointer (glass-light.tsx moves it there;
  // without it the light rises from the middle). Off, it is transparent.
  const glow =
    "radial-gradient(var(--press-light-size, 5rem) circle at var(--press-x, 50%) var(--press-y, 50%), color-mix(in srgb, var(--color-glass-light) calc(var(--press-light) * 100%), transparent), transparent)";
  css.push(
    `  .press, :is(.swell, .swell-within) :is(.artwork, .artwork-edge)::after { background-image: ${glow}; }`,
  );
  // Glass: a near-opaque surface over a backdrop blur, a sheen fading from the top edge, the liquid
  // glass edge, and a hairline. Surfaces read as solid.
  const blur = `blur(${t.material.blur}px) saturate(${t.material.saturate})`;
  const sheen = `linear-gradient(to bottom, var(--color-glass-highlight) 0%, transparent ${t.material["sheen-depth"]}px)`;
  const glass = (bg, border) =>
    `background-color: var(--color-${bg}); background-image: ${glow}, ${sheen}; -webkit-backdrop-filter: ${blur}; backdrop-filter: ${blur}; box-shadow: ${edge};${border ? ` border: ${t.hairline}px solid var(--color-hairline-1);` : ""}`;
  css.push(`  .glass { ${glass("glass", true)} }`);
  // The bar: liquid glass for the navbar and what joins it. Translucent over a stronger blur, a
  // sheen down its whole height as light on a curved pane, a specular top line, a hairline below.
  const barBlur = `blur(${t.material["bar-blur"]}px) saturate(${t.material["bar-saturate"]})`;
  css.push(
    `  .bar-glass { background-color: var(--color-bar); background-image: linear-gradient(to bottom, var(--color-bar-sheen), transparent); -webkit-backdrop-filter: ${barBlur}; backdrop-filter: ${barBlur}; box-shadow: inset 0 1px 0 var(--color-bar-sheen); border-bottom: ${t.hairline}px solid var(--color-hairline-1); }`,
  );
  // Glass that floats over the page, as Apple's regular material: a frosted body over a heavy blur,
  // a half-pixel highlight along its top, a half-pixel stroke round it, and a soft lift beneath, the
  // one shadow the system draws. No gradient but the press's light. The same in light and dark: the
  // dock, quiet and danger controls and the segmented track (bar-float); menus, popovers and
  // notifications (glass-float).
  const floatBlur = `blur(${t.material["float-blur"]}px) saturate(${t.material["float-saturate"]})`;
  const regular = `background-color: var(--color-bar-float); background-image: ${glow}; -webkit-backdrop-filter: ${floatBlur}; backdrop-filter: ${floatBlur}; box-shadow: inset 0 0.5px 0 var(--color-glass-rim), 0 0 0 0.5px var(--color-glass-stroke), 0 10px ${t.material["float-lift"]}px var(--color-glass-lift);`;
  css.push(`  .bar-float { ${regular} }`, `  .glass-float { ${regular} }`);
  // Over a picture the frosted body would read as a gray patch, so floating glass turns clear, as
  // iOS's clear glass does over media: a near-transparent body over the same blur, a brighter
  // highlight and stroke, and white ink. Alike in light and dark: the picture is the same in both.
  css.push(
    `  .on-media :is(.bar-float, .glass-float) { background-color: var(--color-media-glass); color: var(--color-accent-ink); box-shadow: inset 0 0.5px 0 var(--color-media-glass-hi), 0 0 0 0.5px var(--color-media-glass-stroke), 0 10px ${t.material["float-lift"]}px var(--color-glass-lift); }`,
  );
  // Floating glass set on a bar does not float over the page: it keeps its rim and edge but casts
  // no lift. The lift would also be clipped by a scrolling row it sits in (the dashboard's tool
  // capsule in its rail), which drew a hard rectangle around it. A segmented track stands in the
  // page the same way, where its lift read on a light page as a shadow spilling past the control.
  css.push(
    "  :is(.bar-glass .bar-float, .segmented.bar-float) { box-shadow: inset 0 0.5px 0 var(--color-glass-rim), 0 0 0 0.5px var(--color-glass-stroke); }",
  );
  // Prominent glass, as Apple names it: the control or the choice that leads, in the first ink
  // with the page's ink on it, edged and lit like the rest. Controls carry no accent; this is how
  // the one that matters, or the one chosen, stands out.
  css.push(
    `  .glass-prominent { background-color: var(--color-prominent); color: var(--color-page); background-image: ${glow}, linear-gradient(to bottom, var(--color-control-sheen), transparent 75%); -webkit-backdrop-filter: ${blur}; backdrop-filter: ${blur}; box-shadow: ${controlEdge}; }`,
  );
  // Tinted glass, as Apple tints prominent glass: the same material in the accent, for the one
  // action that leads (the primary button): a deep tint over the bar's stronger blur with a sheen
  // from the top. Its hover lifts the tint a few percent toward the page.
  // A quiet edge: a soft rim top and bottom and the shade at its sides, with no glow inside it and
  // no darkened foot, so the accent reads as one calm fill rather than a lit, outlined lozenge.
  const tintedEdge = [
    "inset 0 1px 0 var(--color-tinted-rim)",
    "inset 0 -1px 0 var(--color-tinted-rim)",
    "inset 1px 0 0 var(--color-glass-shade)",
    "inset -1px 0 0 var(--color-glass-shade)",
  ].join(", ");
  css.push(
    `  .glass-tinted { background-color: var(--color-tinted); color: var(--color-accent-ink); background-image: ${glow}, linear-gradient(to bottom, var(--color-control-sheen), transparent 55%); -webkit-backdrop-filter: ${barBlur}; backdrop-filter: ${barBlur}; box-shadow: ${tintedEdge}; }`,
  );
  // A control of floating glass lights faintly under the pointer, as a pressed one lights fully.
  // Prominent glass only lifts a little toward the page's ink on hover: a light or a second ink on
  // a solid first ink reads as a flash.
  css.push(
    "  @media (hover: hover) { :is(a, button).bar-float:hover { --press-light: 0.35; } :is(a, button).glass-prominent:hover:not(:active) { --press-light: 0; background-color: color-mix(in srgb, var(--color-prominent) 88%, var(--color-page)); } :is(a, button).glass-tinted:hover:not(:active) { --press-light: 0; background-color: color-mix(in srgb, var(--color-tinted) 93%, var(--color-page)); } }",
  );
  // The card surface: frosted glass. A translucent body over the blur,
  // a sheen down its upper half, light caught along its top and just inside its edge, a little
  // shade at its foot, and a soft lift beneath. No stroke goes round it: an outline made it a box
  // where light makes it glass. Its border is clear, for the states that color it.
  const cardEdge = [
    "inset 0 1px 1px -0.5px var(--color-card-rim)",
    "inset 0 0 12px -4px var(--color-card-sheen)",
    "inset 0 -10px 16px -14px var(--color-glass-shade)",
    `0 ${t.material["card-lift-y"]}px ${t.material["card-lift-blur"]}px color-mix(in srgb, var(--color-glass-lift) var(--card-lift, 100%), transparent)`,
  ].join(", ");
  css.push(
    `  .card-surface { background-color: var(--color-card-frost); background-image: ${glow}, linear-gradient(to bottom, var(--color-card-sheen), transparent 45%); -webkit-backdrop-filter: ${blur}; backdrop-filter: ${blur}; box-shadow: ${cardEdge}; border: ${t.hairline}px solid transparent; background-origin: border-box; }`,
  );
  // A control's glass where the engine does not draw it: a field, whose element holds nothing but
  // its words, and the small buttons a table holds by the dozen. Solid, so it asks for no blur.
  css.push(
    "  .glass-rest { background-color: var(--color-card); box-shadow: inset 0 1px 1px -0.5px var(--color-card-rim), inset 0 -10px 16px -14px var(--color-glass-shade), 0 2px 6px -2px var(--color-glass-lift); }",
  );
  // The panel band: the band tone alone, flat, with no sheen and no edge, so a band never reads
  // as fading at its top. Sections separate by tone alone.
  css.push(`  .panel-surface { background-color: var(--color-band); }`);
  css.push("}");
  return `${css.join("\n")}\n`;
}

export function generateSwift(t) {
  validate(t);
  const sw = [];
  sw.push("// GENERATED from tokens.json. Do not edit.");
  sw.push("import CoreText");
  sw.push("import SwiftUI");
  sw.push("#if canImport(AppKit) && !canImport(UIKit)");
  sw.push("import AppKit");
  sw.push("#endif\n");
  sw.push("public enum WSTokens {");
  sw.push("  public enum Color {");
  for (const [k, v] of Object.entries(t.color)) {
    sw.push(
      `    public static let ${camel(k)} = SwiftUI.Color(light: ${swColor(v.light)}, dark: ${swColor(v.dark)})`,
    );
  }
  sw.push("  }");
  sw.push(`  public enum Face: String { case ${Object.keys(t.face).map(camel).join(", ")} }`);
  sw.push(
    `  /// The Arabic scripture face's family name, bundled by the app (the web's --font-quran).`,
  );
  sw.push(`  public static let quranFace = ${JSON.stringify(t.face.arabic.app)}`);
  sw.push(
    "  /// The face Persian and Urdu are set in, bundled by the app, and how far over a role's size.",
  );
  sw.push(`  public static let naskhFace = ${JSON.stringify(t.face.naskh.app)}`);
  sw.push(`  public static let naskhScale: CGFloat = ${t.face.naskh.scale}`);
  sw.push(
    "  /// A face's own line, ascent and descent with its leading, at a size: what SwiftUI sets a line",
  );
  sw.push(
    "  /// in before any spacing. The Quran face's is 2.45 em, far past the system's 1.2, so a role's",
  );
  sw.push("  /// line height is measured against the face's own.");
  sw.push("  static func naturalLine(of face: String, size: CGFloat) -> CGFloat {");
  sw.push("    let font = CTFontCreateWithName(face as CFString, size, nil)");
  sw.push("    return CTFontGetAscent(font) + CTFontGetDescent(font) + CTFontGetLeading(font)");
  sw.push("  }");
  sw.push("  public struct TextRole {");
  sw.push(
    "    public let face: Face; public let size: CGFloat; public let lineHeight: CGFloat; public let weight: Font.Weight; public let tracking: CGFloat; public let design: Font.Design; public let textStyle: Font.TextStyle; public let italic: Bool",
  );
  // A struct cannot hold itself; an array is a box that can.
  sw.push("    let compactRoles: [TextRole]");
  sw.push(
    "    /// The role's metrics in a compact width, as a phone takes them on the web; its own where it has none.",
  );
  sw.push("    public var compact: TextRole { compactRoles.first ?? self }");
  sw.push("  }");
  sw.push("  public enum Role {");
  for (const [k, v] of Object.entries(t.type)) {
    const compact = v.phone ? camel(v.phone) : "";
    sw.push(
      `    public static let ${camel(k)} = TextRole(face: .${camel(v.face)}, size: ${v.size}, lineHeight: ${v.lineHeight}, weight: ${WEIGHT[v.weight]}, tracking: ${v.tracking}, design: ${design(v.face)}, textStyle: .${v.textStyle}, italic: ${v.style === "italic"}, compactRoles: [${compact}])`,
    );
  }
  sw.push("  }");
  const group = (name, obj, type = "CGFloat") => {
    sw.push(`  public enum ${name} {`);
    for (const [k, v] of values(obj)) sw.push(`    public static let ${camel(k)}: ${type} = ${v}`);
    sw.push("  }");
  };
  group("Space", t.space);
  group("Radius", t.radius);
  sw.push(`  public static let hairline: CGFloat = ${t.hairline}`);
  group("Icon", t.icon);
  group("Screen", t.screen);
  group("Figure", t.figure);
  group("Material", t.material);
  sw.push("  public enum Aspect {");
  for (const [k, v] of values(t.aspect))
    sw.push(`    public static let ${camel(k)}: CGFloat = ${v[0]}.0 / ${v[1]}.0`);
  sw.push("  }");
  group("Opacity", t.opacity, "Double");
  sw.push("  public enum Motion {");
  for (const [k, v] of values(t.motion.duration))
    sw.push(`    public static let ${camel(k)}: Double = ${v.ms / 1000}  // ${v.use}`);
  sw.push(`    public static let pressScale: CGFloat = ${t.motion.press.scale}`);
  sw.push(`    public static let pressOpacity: Double = ${t.motion.press.opacity}`);
  sw.push(`    public static let pressRelease: Double = ${t.motion.press.ms / 1000}`);
  sw.push("    public enum Spring {");
  for (const [k, v] of values(t.motion.spring))
    sw.push(
      `      public static let ${camel(k)}: Animation = .spring(duration: ${v.duration}, bounce: ${v.bounce})`,
    );
  sw.push("    }");
  sw.push(`    public static let rise: CGFloat = ${t.motion.enter.rise}`);
  sw.push(`    public static let pullShare: CGFloat = ${t.motion.pull.share}`);
  sw.push(`    public static let pullSpeed: Double = ${t.motion.pull.speed}`);
  sw.push("    public enum Curve {");
  for (const [k, v] of values(t.motion.curve))
    sw.push(
      `      public static func ${camel(k)}(_ duration: Double) -> Animation { .timingCurve(${v.join(", ")}, duration: duration) }`,
    );
  sw.push("    }");
  sw.push("  }");
  // Quran Study's own look (the manifest's `study`), which only that app draws.
  sw.push(
    "  /// Quran Study's own look: paper, ink, rules and one rubric red, set in the voice face.",
  );
  sw.push("  public enum Study {");
  sw.push("    public enum Color {");
  for (const [k, v] of Object.entries(t.study.color)) {
    sw.push(
      `      public static let ${camel(k)} = SwiftUI.Color(light: ${swColor(v.light)}, dark: ${swColor(v.dark)})`,
    );
  }
  sw.push("    }");
  sw.push("    public enum Role {");
  for (const [k, v] of Object.entries(t.study.type)) {
    sw.push(
      `      public static let ${camel(k)} = TextRole(face: .${camel(v.face)}, size: ${v.size}, lineHeight: ${v.lineHeight}, weight: ${WEIGHT[v.weight]}, tracking: ${v.tracking}, design: ${design(v.face)}, textStyle: .${v.textStyle}, italic: ${v.style === "italic"}, compactRoles: [])`,
    );
  }
  sw.push("    }");
  sw.push("    public enum Radius {");
  for (const [k, v] of values(t.study.radius))
    sw.push(`      public static let ${camel(k)}: CGFloat = ${v}`);
  sw.push("    }");
  sw.push("  }");
  sw.push("}\n");
  sw.push("public extension View {");
  sw.push(
    "  /// Apply a type role. Call the role, never a point size. `weight` steps a stressed run up.",
  );
  sw.push(
    "  func role(_ r: WSTokens.TextRole, weight: Font.Weight? = nil) -> some View { modifier(WSTokens.RoleModifier(role: r, weight: weight)) }",
  );
  sw.push("}\n");
  sw.push("public extension WSTokens {");
  sw.push(
    "  /// The manifest's size and leading, scaled with Dynamic Type from the role's text style, and the",
  );
  sw.push("  /// role's compact metrics in a compact width, as a phone takes them on the web.");
  sw.push("  struct RoleModifier: ViewModifier {");
  sw.push("    let role: TextRole");
  sw.push("    let weight: Font.Weight?");
  sw.push("    @ScaledMetric private var size: CGFloat");
  sw.push("    @ScaledMetric private var lineHeight: CGFloat");
  sw.push("    @ScaledMetric private var compactSize: CGFloat");
  sw.push("    @ScaledMetric private var compactLineHeight: CGFloat");
  sw.push("    #if os(iOS)");
  sw.push("    @Environment(\\.horizontalSizeClass) private var sizeClass");
  sw.push("    private var compact: Bool { sizeClass == .compact }");
  sw.push("    #else");
  sw.push("    private var compact: Bool { false }");
  sw.push("    #endif");
  sw.push("");
  sw.push("    public init(role: TextRole, weight: Font.Weight? = nil) {");
  sw.push("      self.role = role");
  sw.push("      self.weight = weight");
  sw.push("      _size = ScaledMetric(wrappedValue: role.size, relativeTo: role.textStyle)");
  sw.push(
    "      _lineHeight = ScaledMetric(wrappedValue: role.lineHeight, relativeTo: role.textStyle)",
  );
  sw.push(
    "      _compactSize = ScaledMetric(wrappedValue: role.compact.size, relativeTo: role.compact.textStyle)",
  );
  sw.push(
    "      _compactLineHeight = ScaledMetric(wrappedValue: role.compact.lineHeight, relativeTo: role.compact.textStyle)",
  );
  sw.push("    }");
  sw.push("");
  sw.push("    public func body(content: Content) -> some View {");
  sw.push("      let r = compact ? role.compact : role");
  sw.push("      let s = compact ? compactSize : size");
  sw.push("      let line = compact ? compactLineHeight : lineHeight");
  sw.push(
    "      // Arabic scripture is set in the Quran face the app bundles, as the web loads it; the rest in the system's.",
  );
  sw.push(
    "      let font = r.face == .arabic ? Font.custom(WSTokens.quranFace, size: s) : Font.system(size: s, weight: weight ?? r.weight, design: r.design)",
  );
  sw.push("      return content");
  sw.push("        .font(r.italic ? font.italic() : font)");
  sw.push(
    "        // The manifest's tracking is points at 16, as the web's em is, so it grows with the size.",
  );
  sw.push("        .tracking(r.tracking * s / 16)");
  sw.push(
    "        // The role's line against the face's own: the system's is about 1.2 of its size; the",
  );
  sw.push(
    "        // Quran face's own already passes the role's line, so it takes none (the web sets 46px exactly).",
  );
  sw.push(
    "        .modifier(RoleLine(line: line, natural: r.face == .arabic ? WSTokens.naturalLine(of: WSTokens.quranFace, size: s) : s * 1.2, exact: r.face != .arabic && r.lineHeight > r.size))",
  );
  sw.push("    }");
  sw.push("  }");
  sw.push("}\n");
  sw.push(
    "/// A role's line as the manifest sets it, as the web does: where it is tighter than the face's own",
  );
  sw.push(
    "/// (a display title's two lines, which stood far apart at the system's), exactly it, from iOS 26,",
  );
  sw.push(
    "/// which can set a line's height; otherwise the space past the face's own, which can only add.",
  );
  sw.push(
    "/// Never for the Quran's face (`exact`), whose own line stands taller than its role's for its marks,",
  );
  sw.push(
    "/// nor a role set solid, its line its size (the numeral), which stands on one line, where an exact",
  );
  sw.push("/// line would only shrink its box and move what is set against it.");
  sw.push("private struct RoleLine: ViewModifier {");
  sw.push("  let line: CGFloat");
  sw.push("  let natural: CGFloat");
  sw.push("  let exact: Bool");
  sw.push("");
  sw.push("  @ViewBuilder");
  sw.push("  func body(content: Content) -> some View {");
  sw.push("    if #available(iOS 26, macOS 26, *), exact, line < natural {");
  sw.push("      content.lineHeight(.exact(points: line))");
  sw.push("    } else {");
  sw.push("      content.lineSpacing(max(0, line - natural))");
  sw.push("    }");
  sw.push("  }");
  sw.push("}\n");
  sw.push("private extension SwiftUI.Color {");
  sw.push(
    "  init(light: (Double, Double, Double, Double), dark: (Double, Double, Double, Double)) {",
  );
  sw.push("    #if canImport(UIKit)");
  sw.push("    self.init(uiColor: UIColor { trait in");
  sw.push("      let c = trait.userInterfaceStyle == .dark ? dark : light");
  sw.push("      return UIColor(red: c.0, green: c.1, blue: c.2, alpha: c.3)");
  sw.push("    })");
  sw.push("    #elseif canImport(AppKit)");
  sw.push("    self.init(nsColor: NSColor(name: nil) { appearance in");
  sw.push(
    "      let c = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? dark : light",
  );
  sw.push("      return NSColor(srgbRed: c.0, green: c.1, blue: c.2, alpha: c.3)");
  sw.push("    })");
  sw.push("    #else");
  sw.push("    self.init(red: light.0, green: light.1, blue: light.2, opacity: light.3)");
  sw.push("    #endif");
  sw.push("  }");
  sw.push("}");
  return `${sw.join("\n")}\n`;
}

// Kotlin's hard keywords, which a token's name is quoted around rather than renamed.
const KOTLIN_KEYWORDS = new Set(
  "as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while".split(
    " ",
  ),
);
const kt = (k) => {
  const name = camel(k);
  return KOTLIN_KEYWORDS.has(name) ? `\`${name}\`` : name;
};
const ktFloat = (n) => `${n}f`;
const ktColor = (s) => {
  const [r, g, b, a] = parseColor(s);
  return `rgba(${r}, ${g}, ${b}, ${ktFloat(a)})`;
};
const KT_WEIGHT = { 400: "Normal", 500: "Medium", 600: "SemiBold", 700: "Bold" };
const pascal = (s) => camel(s).replace(/^\w/, (c) => c.toUpperCase());

/**
 * The Android app's values, for Jetpack Compose: `packages/tokens/kotlin`, which the app compiles as
 * a source folder. Values only; what draws with them is the hand-written file beside it.
 */
export function generateKotlin(t) {
  validate(t);
  const k = [];
  k.push("// GENERATED from tokens.json. Do not edit.");
  k.push("package org.wikisubmission.tokens\n");
  k.push("import androidx.compose.animation.core.CubicBezierEasing");
  k.push("import androidx.compose.ui.text.font.FontWeight");
  k.push("import androidx.compose.ui.unit.Dp");
  k.push("import androidx.compose.ui.unit.dp\n");
  k.push(
    "/** A color in both appearances. `Tone.color`, beside this file, reads the one in use. */",
  );
  k.push(
    "class Tone(val light: androidx.compose.ui.graphics.Color, val dark: androidx.compose.ui.graphics.Color)\n",
  );
  k.push(`enum class Face { ${Object.keys(t.face).map(pascal).join(", ")} }\n`);
  k.push("/**");
  k.push(
    " * A type role as the manifest sets it: size and line in scaled pixels, tracking in points at",
  );
  k.push(
    " * 16 as the web's em is. `compact` is the role a phone takes in its place, where it has one.",
  );
  k.push(" */");
  k.push("class TextRole(");
  k.push("  val face: Face,");
  k.push("  val size: Float,");
  k.push("  val lineHeight: Float,");
  k.push("  val weight: FontWeight,");
  k.push("  val tracking: Float,");
  k.push("  val italic: Boolean,");
  k.push("  val compact: TextRole? = null,");
  k.push(")\n");
  k.push("/** A spring as Apple names one: a perceptual duration in seconds and a bounce. */");
  k.push("class Spring(val duration: Float, val bounce: Float)\n");
  k.push("private fun rgba(r: Int, g: Int, b: Int, a: Float) =");
  k.push("  androidx.compose.ui.graphics.Color(r / 255f, g / 255f, b / 255f, a)\n");
  k.push("object WSTokens {");
  k.push("  object Color {");
  for (const [name, v] of Object.entries(t.color))
    k.push(`    val ${kt(name)} = Tone(${ktColor(v.light)}, ${ktColor(v.dark)})`);
  k.push("  }\n");
  k.push("  /** The Arabic scripture face's family name, which the app bundles. */");
  k.push(`  const val quranFace = ${JSON.stringify(t.face.arabic.app)}`);
  k.push(`  /** How far over a role's size Persian and Urdu are set. */`);
  k.push(`  const val naskhScale = ${ktFloat(t.face.naskh.scale)}\n`);
  // A role names the role a phone takes, and an object's values are made in the order written, so
  // a role stands after the one it names.
  const written = new Set();
  const roles = [];
  const write = (name) => {
    if (written.has(name)) return;
    written.add(name);
    const v = t.type[name];
    if (v.phone) write(v.phone);
    roles.push(
      `    val ${kt(name)} = TextRole(Face.${pascal(v.face)}, ${ktFloat(v.size)}, ${ktFloat(v.lineHeight)}, FontWeight.${KT_WEIGHT[v.weight]}, ${ktFloat(v.tracking)}, ${v.style === "italic"}${v.phone ? `, ${kt(v.phone)}` : ""})`,
    );
  };
  for (const name of Object.keys(t.type)) write(name);
  k.push("  object Role {", ...roles, "  }\n");
  const group = (name, obj, value) => {
    k.push(`  object ${name} {`);
    for (const [key, v] of values(obj)) k.push(`    val ${kt(key)} = ${value(v)}`);
    k.push("  }\n");
  };
  const dp = (v) => `${v}.dp`;
  group("Space", t.space, dp);
  group("Radius", t.radius, dp);
  k.push(`  val hairline: Dp = ${dp(t.hairline)}\n`);
  group("Icon", t.icon, dp);
  group("Screen", t.screen, dp);
  // The widths where a layout changes, which a window is measured against: Android has no size
  // class of its own to ask, as iOS has.
  group("Breakpoint", t.breakpoint, dp);
  group("Figure", t.figure, dp);
  group("Material", t.material, ktFloat);
  group("Aspect", t.aspect, (v) => `${v[0]}f / ${v[1]}f`);
  group("Opacity", t.opacity, ktFloat);
  k.push("  object Motion {");
  k.push("    /** Milliseconds. */");
  k.push("    object Duration {");
  for (const [key, v] of values(t.motion.duration))
    k.push(`      const val ${kt(key)} = ${v.ms} // ${v.use}`);
  k.push("    }\n");
  k.push(`    const val pressScale = ${ktFloat(t.motion.press.scale)}`);
  k.push(`    const val pressOpacity = ${ktFloat(t.motion.press.opacity)}`);
  k.push(`    const val pressRelease = ${t.motion.press.ms}`);
  k.push(`    val rise: Dp = ${dp(t.motion.enter.rise)}`);
  k.push(`    const val pullShare = ${ktFloat(t.motion.pull.share)}`);
  k.push(`    const val pullSpeed = ${ktFloat(t.motion.pull.speed)}\n`);
  k.push("    object Springs {");
  for (const [key, v] of values(t.motion.spring))
    k.push(`      val ${kt(key)} = Spring(${ktFloat(v.duration)}, ${ktFloat(v.bounce)})`);
  k.push("    }\n");
  k.push("    object Curve {");
  for (const [key, v] of values(t.motion.curve))
    k.push(`      val ${kt(key)} = CubicBezierEasing(${v.map(ktFloat).join(", ")})`);
  k.push("    }");
  k.push("  }");
  k.push("}");
  return `${k.join("\n")}\n`;
}
