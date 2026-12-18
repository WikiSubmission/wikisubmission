import { site } from "@ws/site";

/**
 * What the site rests on, each belief resting on a verse: one paragraph and a picture. The home shows them all. Where a belief leans on Dr. Khalifa's findings or is our own
 * reading, the words say so, and never let it stand as the Quran's own.
 */
export interface Tenet {
  id: string;
  title: string;
  /** The belief and what more is said of it, one paragraph. */
  body: string;
  chapter: number;
  verse: number;
  /**
   * A picture for a place that gives this tenet room (the home's). It is a stored graphic with a
   * transparent ground (ink alone, so a dark page inverts it), from the artwork bucket, and is
   * decoration: the words say the belief.
   */
  graphic?: { src: string; width: number; height: number };
}

const graphic = (file: string) => ({
  src: `${site.artwork}/graphics/${file}`,
  width: 1536,
  height: 1024,
});

export const tenets: readonly Tenet[] = [
  {
    id: "devotion",
    title: "Devotion to God alone",
    body: "We direct our prayers to God alone. No person or idol shares in the worship we give Him.",
    chapter: 3,
    verse: 64,
    graphic: graphic(
      "figure-looking-straight-towards-screen-with-index-finger-out-transparent-25.png",
    ),
  },
  {
    id: "scripture",
    title: "A complete, verifiable scripture",
    body: "We believe scripture is complete and fully detailed. Dr. Rashad Khalifa found its Arabic text built on the number 19, in counts anyone can check.",
    chapter: 74,
    verse: 30,
    graphic: graphic("searching-scripture-transparent.png"),
  },
  {
    id: "abraham",
    title: "The religion of Abraham",
    body: "We follow the religion of Abraham, who devoted himself to God alone. What matters is faith in God and the Last Day, and a life of good deeds.",
    chapter: 2,
    verse: 62,
    graphic: graphic("figures-gathered-around-a-unifying-light-transparent-28.png"),
  },
  {
    id: "one-message",
    title: "One message in every scripture",
    body: "We believe in all the scriptures God sent and make no distinction among His messengers. Each carries one message: worship God alone and live righteously.",
    chapter: 2,
    verse: 285,
    graphic: graphic("multiple-books-connected-to-a-central-light-source-transparent.png"),
  },
  {
    id: "no-intercessors",
    title: "Nothing between a person and God",
    body: "We turn to God directly. No saint, prophet, or scholar stands between a person and Him.",
    chapter: 39,
    verse: 3,
    graphic: graphic("figurre-direct-connection-between-him-and-light-transparent.png"),
  },
  {
    id: "freedom",
    title: "Freedom of belief",
    body: "Faith is a personal choice. No family, community, or government has the right to impose it, and judgment belongs to God alone.",
    chapter: 2,
    verse: 256,
    graphic: graphic("figures-holding-hands-in-unity-transparent.png"),
  },
  {
    id: "righteousness",
    title: "A righteous life",
    body: "Faith shows in how we live. We pray, give to people in need, keep our promises, and stay patient in hardship.",
    chapter: 2,
    verse: 177,
    graphic: graphic("scale-of-deeds-transparent.png"),
  },
  {
    id: "verification",
    title: "Reason and evidence",
    body: "We are responsible for what we accept as true. We ask questions and check the evidence for ourselves.",
    chapter: 17,
    verse: 36,
    graphic: graphic("figure-studying-computer-transparent.png"),
  },
];
