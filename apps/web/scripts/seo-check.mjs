// Reads the sitemaps of a running build and checks every page the way a search engine and a link
// preview read it. Run before a deploy:
//   pnpm --filter @ws/web seo:check                  (against http://localhost:3000)
//   pnpm --filter @ws/web seo:check https://host     (against another origin)
// The sitemaps name the public origin; each address is fetched from the origin given instead.

import { CARD_SIZE as CARD } from "../lib/meta/card-spec.ts";
import { DESCRIPTION, TITLE_MAX } from "../lib/meta/page-meta.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");

const findings = [];
const fail = (url, message) => findings.push(`${url}  ${message}`);

/** The public origin's address, fetched from the origin under test. */
const local = (url) => {
  const u = new URL(url);
  return `${base}${u.pathname}${u.search}`;
};

const text = async (url) => {
  const res = await fetch(local(url), { redirect: "manual" });
  if (res.status !== 200) throw new Error(`${res.status}`);
  return res.text();
};

const locs = (xml) =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

const meta = (html, attr, name) => {
  const tag = html.match(new RegExp(`<meta [^>]*${attr}="${name}"[^>]*>`))?.[0];
  const content = tag?.match(/content="([^"]*)"/)?.[1];
  return content === undefined ? undefined : decode(content);
};

/** A JPEG's size, from the first frame header among its segments. */
const jpegSize = (bytes) => {
  const view = new DataView(bytes);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
  let at = 2;
  while (at + 9 < view.byteLength && view.getUint8(at) === 0xff) {
    const marker = view.getUint8(at + 1);
    // A frame header (baseline, extended or progressive) carries the height, then the width.
    if (marker >= 0xc0 && marker <= 0xc2)
      return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
    at += 2 + view.getUint16(at + 2);
  }
  return null;
};

const cards = new Map();
async function checkCard(page, url) {
  if (!cards.has(url))
    cards.set(
      url,
      fetch(local(url)).then(async (res) => {
        if (res.status !== 200) return `returns ${res.status}`;
        const type = res.headers.get("content-type") ?? "";
        if (!type.startsWith("image/jpeg")) return `is ${type}, not image/jpeg`;
        const size = jpegSize(await res.arrayBuffer());
        if (size?.width !== CARD.width || size?.height !== CARD.height)
          return `is ${size?.width}x${size?.height}, not ${CARD.width}x${CARD.height}`;
        return null;
      }),
    );
  const problem = await cards.get(url);
  if (problem) fail(page, `og:image ${url} ${problem}`);
}

const descriptions = new Map();
async function checkPage(url) {
  let html;
  try {
    html = await text(url);
  } catch (error) {
    return fail(url, `returns ${error.message}`);
  }
  const title = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "");
  if (!title) fail(url, "has no title");
  else if (title.length > TITLE_MAX) fail(url, `title is ${title.length} characters: ${title}`);

  const description = meta(html, "name", "description");
  if (!description) fail(url, "has no description");
  else {
    const { length } = description;
    if (length < DESCRIPTION.min || length > DESCRIPTION.max)
      fail(url, `description is ${length} characters`);
    const twin = descriptions.get(description);
    if (twin) fail(url, `shares its description with ${twin}`);
    else descriptions.set(description, url);
  }

  const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  const same = (a, b) => a?.replace(/\/$/, "") === b.replace(/\/$/, "");
  if (!same(canonical, url)) fail(url, `canonical is ${canonical ?? "missing"}`);

  const robots = meta(html, "name", "robots");
  if (robots?.includes("noindex")) fail(url, "is in a sitemap and says noindex");

  const image = meta(html, "property", "og:image");
  if (!image) fail(url, "has no og:image");
  else await checkCard(url, image);

  const graphs = [...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)];
  if (!graphs.length) fail(url, "has no JSON-LD");
  for (const [, json] of graphs) {
    try {
      JSON.parse(json);
    } catch {
      fail(url, "has JSON-LD that does not parse");
    }
  }
}

/** Runs the work at most `limit` at a time. */
async function pool(items, limit, work) {
  let next = 0;
  const run = async () => {
    while (next < items.length) await work(items[next++]);
  };
  await Promise.all(Array.from({ length: limit }, run));
}

const index = await text(`${base}/sitemap.xml`);
const sections = locs(index);
const pages = [];
for (const section of sections) pages.push(...locs(await text(section)));
if (!pages.length) fail(`${base}/sitemap.xml`, "lists no pages");
await pool(pages, 8, checkPage);

if (findings.length) {
  console.error(
    `seo:check: ${findings.length} finding(s) across ${pages.length} pages\n${findings.join("\n")}`,
  );
  process.exit(1);
}
console.log(
  `seo:check: ${pages.length} pages in ${sections.length} sitemaps, ${cards.size} cards, all clean`,
);
