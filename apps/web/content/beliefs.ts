import { site } from "@ws/site";

/**
 * What the site rests on, each belief resting on a verse: a sentence, what more is said of it, and
 * a picture. The home shows them all. Where a belief leans on Dr. Khalifa's findings or is our own
 * reading, the words say so, and never let it stand as the Quran's own.
 */
export interface Tenet {
  id: string;
  title: string;
  /** The belief in a sentence or two. */
  body: string;
  /** What more is said of it, a paragraph each. */
  more: readonly string[];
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
    more: [
      "We express our devotion in the Contact Prayers, when we fast, when we give to others, and whenever we ask God for help.",
      "We share common ground with people of earlier scripture when we worship God alone and take no one as a lord in His place.",
    ],
    chapter: 3,
    verse: 64,
    graphic: graphic(
      "figure-looking-straight-towards-screen-with-index-finger-out-transparent-25.png",
    ),
  },
  {
    id: "scripture",
    title: "A complete, verifiable scripture",
    body: "We believe scripture is complete and fully detailed. Dr. Rashad Khalifa traced a pattern in the Arabic text to the number 19.",
    more: [
      "Dr. Khalifa counted nineteen letters in the opening sentence of the Arabic text. He also found that each word in that sentence occurs a multiple of nineteen times throughout the text.",
      "Anyone with the Arabic text can check those counts.",
    ],
    chapter: 74,
    verse: 30,
    graphic: graphic("searching-scripture-transparent.png"),
  },
  {
    id: "abraham",
    title: "The religion of Abraham",
    body: "Abraham devoted himself to God alone. What matters is faith in God and the Last Day, and a life of good deeds.",
    more: [
      "Verse 3:67 describes Abraham as a monotheist who submitted to God. He was neither a Jew nor a Christian.",
      "We call this way of life Submission because it describes what Abraham practiced. Anyone can follow it, whatever their background.",
    ],
    chapter: 2,
    verse: 62,
    graphic: graphic("figures-gathered-around-a-unifying-light-transparent-28.png"),
  },
  {
    id: "one-message",
    title: "One message in every scripture",
    body: "We believe in all the scriptures God sent. We make no distinction among His messengers.",
    more: [
      "Each scripture came to its people in their own language, and the core is the same: worship God alone and live righteously. That is why the passages below stand side by side, each in its own words.",
      "Honoring a messenger means obeying the message he brought. It never means praying to him or placing him between a person and God.",
    ],
    chapter: 2,
    verse: 285,
    graphic: graphic("multiple-books-connected-to-a-central-light-source-transparent.png"),
  },
  {
    id: "no-intercessors",
    title: "Nothing between a person and God",
    body: "We turn to God directly for forgiveness. We need no saint, prophet, or scholar to bring us closer to Him.",
    more: [
      "There are no intermediaries to approach and no clergy to confess to. A person turns to God in prayer, repents to Him, and asks Him, and He is near and answers, as 2:186 says.",
      "That rules out saints, shrines, and scholars as ways to God. A teacher can explain the text, but cannot forgive, mediate, or stand in for anyone before Him.",
    ],
    chapter: 39,
    verse: 3,
    graphic: graphic("figurre-direct-connection-between-him-and-light-transparent.png"),
  },
  {
    id: "freedom",
    title: "Freedom of belief",
    body: "Faith is a personal choice. No family, community, or government has the right to impose it.",
    more: [
      "No one should be punished for leaving a religion or for choosing never to join one.",
      "Where people disagree, the answer is the text and the evidence, offered once and left to the listener. Judgment belongs to God alone.",
    ],
    chapter: 2,
    verse: 256,
    graphic: graphic("figures-holding-hands-in-unity-transparent.png"),
  },
  {
    id: "righteousness",
    title: "A righteous life",
    body: "Faith shows in how we live. We keep our promises, care for orphans and people in need, and stay patient in hardship.",
    more: [
      "We give to relatives, orphans, and the poor. We observe the Contact Prayers and give the obligatory charity, even when times are hard.",
      "We hold that prayer and charity without honest dealing are not enough, and honesty without devotion is not enough either. The two belong together.",
    ],
    chapter: 2,
    verse: 177,
    graphic: graphic("scale-of-deeds-transparent.png"),
  },
  {
    id: "verification",
    title: "Reason and evidence",
    body: "We are responsible for what we accept as true. We ask questions and check the evidence for ourselves.",
    more: [
      "We will each be asked how we used our hearing, our sight, and our hearts.",
      "We publish the text and its sources so you can read the verses, count the letters, and check the references yourself.",
    ],
    chapter: 17,
    verse: 36,
    graphic: graphic("figure-studying-computer-transparent.png"),
  },
];
