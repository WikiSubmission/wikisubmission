// A community blog on WordPress.com as a source: a document per post.

import { clean, decodeEntities, htmlBlocks, htmlParagraphs, windows } from "../text.ts";
import { PAGE_MS, type Reader, within } from "./common.ts";

/** A WordPress.com site's address: `quranstudy19.wordpress.com`. Nothing that could leave its path. */
const SITE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

/** A WordPress.com site's public posts API. */
const postsApi = (site: string) =>
  `https://public-api.wordpress.com/wp/v2/sites/${encodeURIComponent(site)}/posts`;

/**
 * A community blog on WordPress.com, named by the source's `settings`: `site` (its WordPress.com
 * address) and `name` (how an answer credits it). A document per post, a passage per window of
 * its paragraphs, linked to the post. The post list is read in full each run, but a post's text
 * is only fetched when its modified time changed, and then with the rest of its page of the list
 * in one request, so a first run costs a request per hundred posts rather than one per post.
 * With `source.after`, both lists hold only the posts published since (`new-works.ts`).
 */
export const blog: Reader = async function* (_db, source, signal) {
  const site = typeof source.settings.site === "string" ? source.settings.site : "";
  const name = typeof source.settings.name === "string" ? source.settings.name : source.id;
  if (!SITE.test(site)) throw new Error(`${source.id}: settings.site is not a site's address`);
  const after = source.after ? `&after=${encodeURIComponent(source.after)}` : "";
  const authors = new Map<number, string>();
  for (let page = 1; ; page++) {
    const response = await fetch(
      `https://public-api.wordpress.com/rest/v1.1/sites/${encodeURIComponent(site)}/posts/?number=100&page=${page}&order_by=ID&order=ASC&fields=ID,author${after}`,
      { signal: within(PAGE_MS, signal) },
    );
    if (!response.ok) throw new Error(`${site} bylines, page ${page}: ${response.status}`);
    const body = (await response.json()) as {
      posts: Array<{ ID: number; author?: { name?: string } }>;
    };
    for (const post of body.posts)
      if (post.author?.name) authors.set(post.ID, clean(decodeEntities(post.author.name)));
    if (body.posts.length < 100) break;
  }
  type Post = {
    id: number;
    date: string;
    modified: string;
    link: string;
    title: { rendered: string };
  };
  for (let page = 1; ; page++) {
    const res = await fetch(
      `${postsApi(site)}?per_page=100&page=${page}&orderby=id&order=asc&_fields=id,date,modified,link,title${after}`,
      { signal: within(PAGE_MS, signal) },
    );
    // Past the last page the API answers 400 rather than an empty list. Any other 400 fails the
    // source, so its later posts are never taken for posts that were removed.
    if (res.status === 400 && page > 1) {
      const body = (await res.json().catch(() => ({}))) as { code?: string };
      if (body.code === "rest_post_invalid_page_number") return;
      throw new Error(`${site} posts, page ${page}: 400 ${body.code ?? ""}`.trim());
    }
    if (!res.ok) throw new Error(`${site} posts, page ${page}: ${res.status}`);
    const posts = (await res.json()) as Post[];
    let texts: Promise<Map<number, string>> | null = null;
    const textOf = (id: number) => {
      texts ??= fetch(
        `${postsApi(site)}?per_page=100&include=${posts.map((p) => p.id).join(",")}&_fields=id,content`,
        { signal: AbortSignal.timeout(PAGE_MS) },
      ).then(async (r) => {
        if (!r.ok) throw new Error(`${site} texts, page ${page}: ${r.status}`);
        const rows = (await r.json()) as Array<{ id: number; content: { rendered: string } }>;
        return new Map(rows.map((row) => [row.id, row.content.rendered]));
      });
      // A failed page fetch is tried again by the next post that needs it.
      texts.catch(() => {
        texts = null;
      });
      return texts.then((m) => m.get(id));
    };
    for (const post of posts) {
      if (!authors.has(post.id)) {
        source.unavailable?.push({
          key: String(post.id),
          url: post.link,
          reason: "The publisher restricts this post in its public archive.",
        });
        continue;
      }
      const title = clean(decodeEntities(post.title.rendered.replace(/<[^>]+>/g, " ")));
      yield {
        key: String(post.id),
        title,
        url: post.link,
        meta: {
          blog: name,
          publisher: name,
          author: authors.get(post.id) ?? "",
          published: post.date.slice(0, 10),
          // No note: a post's description is written for readers (`ai:write descriptions`) or by
          // an editor; "An article published by Quran Talk" said nothing a card's byline did not.
        },
        // The credit is part of every passage, so a renamed blog is indexed again.
        fingerprint: `${name}|${authors.get(post.id) ?? ""}|${post.link}|${post.modified}`,
        material: async () => {
          const html = await textOf(post.id);
          if (html === undefined) throw new Error(`${post.link}: no text`);
          // Each piece says what it was on the page (a heading, a quotation, a list's item), so
          // the work's page sets it as the post was set; the words are what the passages hold.
          return htmlBlocks(html).map((p) => ({
            body: p.text,
            location_kind: "paragraph" as const,
            meta: {
              url: post.link,
              ...(p.shape === "paragraph" ? {} : { shape: p.shape }),
              ...(p.level ? { level: p.level } : {}),
              ...(p.ordered ? { ordered: true } : {}),
            },
          }));
        },
        passages: async () => {
          const html = await textOf(post.id);
          if (html === undefined) throw new Error(`${post.link}: no text`);
          return windows(htmlParagraphs(html)).map((w) => ({
            body: w.text,
            locator: "",
            meta: { url: post.link },
            context: `${title}, by ${authors.get(post.id) || name}`,
          }));
        },
      };
    }
    if (posts.length < 100) return;
  }
};
