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
    body: "Worship belongs to God and to no one else. No idols, no intermediaries, no clergy standing between a person and their Lord.",
    more: [
      "Devotion is not kept for a holy place, a holy person, or a holy time. It goes to God alone: in the Contact Prayers, in charity and fasting, and in asking Him directly for what one needs.",
      "Quran 3:64 calls the people of earlier scripture to a word they share: worship none but God, set nothing beside Him, and take no one as a lord in His place.",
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
    body: "The Quran is complete and fully detailed. Dr. Rashad Khalifa's work showed its text is built on the number 19, a structure anyone can count and check.",
    more: [
      "Its opening sentence, In the name of God, Most Gracious, Most Merciful, has nineteen letters in the Arabic, and its words recur through the Quran in multiples of nineteen, as Dr. Khalifa counted them.",
      "The counts can be checked by anyone with the Arabic text, so a reader can verify the claim instead of taking it on trust.",
    ],
    chapter: 74,
    verse: 30,
    graphic: graphic("searching-scripture-transparent.png"),
  },
  {
    id: "abraham",
    title: "The religion of Abraham",
    body: "Submission to God is the religion of Abraham. Whoever believes in God, believes in the Last Day, and leads a righteous life belongs to it, whatever they were called before.",
    more: [
      "Quran 3:67 says Abraham was neither a Jew nor a Christian but a monotheist, a submitter. The word describes a way of life, not a membership.",
      "So it belongs to anyone, in any community, before the Quran or after it, who devotes themselves to God alone, believes in the Last Day and leads a righteous life, as 2:62 says. That is why we say Submission: it names what Abraham practiced, and we claim no more for ourselves than to follow it.",
    ],
    chapter: 2,
    verse: 62,
    graphic: graphic("figures-gathered-around-a-unifying-light-transparent-28.png"),
  },
  {
    id: "one-message",
    title: "One message in every scripture",
    body: "The same God sent the Torah, the Gospel, and the Quran. A believer makes no distinction among His messengers, and honors none above the rest.",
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
    body: "No saint, prophet, or scholar brings anyone closer to God. Prayer and repentance go to Him directly, and He answers them directly.",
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
    body: "There is no compulsion in religion. Disagreement is answered with the text, never with force, and no one is judged but by God.",
    more: [
      "Belief that is forced is not belief, so no state, family, or community may impose it, and no one may be punished for leaving or for never joining.",
      "Where people disagree, the answer is the text and the evidence, offered once and left to the listener. Judgment belongs to God alone.",
    ],
    chapter: 2,
    verse: 256,
    graphic: graphic("figures-holding-hands-in-unity-transparent.png"),
  },
  {
    id: "righteousness",
    title: "A righteous life",
    body: "Belief shows in deeds: honesty, kindness to parents, care for the orphan and the poor, keeping one's word, and patience in hardship.",
    more: [
      "Quran 2:177 describes righteousness as belief together with action: giving to relatives, orphans, and the poor, keeping the prayer and the charity, honoring one's pledges, and being patient in hardship.",
      "We hold that prayer and charity without honest dealing are not enough, and honesty without devotion is not enough either. The two belong together.",
    ],
    chapter: 2,
    verse: 177,
    graphic: graphic("scale-of-deeds-transparent.png"),
  },
  {
    id: "verification",
    title: "Reason and evidence",
    body: "The Quran asks to be verified, not merely accepted. Faith does not require setting the mind aside; it asks the mind to look.",
    more: [
      "Quran 17:36 tells the believer not to follow what he has no knowledge of, because hearing, sight, and the heart will each be questioned. That is a call to examine, not to accept.",
      "So we publish the text, its structure, and its sources in the open, and invite anyone to check them: read the verses, count the letters, follow the citations.",
    ],
    chapter: 17,
    verse: 36,
    graphic: graphic("figure-studying-computer-transparent.png"),
  },
];
