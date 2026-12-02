import { plainState, verseHref } from "../lib/reader/href";

// One God across the scriptures: the universal message Dr. Rashad Khalifa pointed to. The Quran's
// two verses are copies of the database's text, so a correction there is made here too; 112:1
// closes the quotation the book carries on into 112:2. Hebrew is the Masoretic text, Greek the
// received text, Bible English the King James Version (public domain), Mark 12:29 from "Hear, O
// Israel" as far as its Greek here runs. The Sanskrit is the Upanishad's phrase as commonly printed.

export interface Passage {
  /** The original script, when we hold it. */
  original?: string;
  /** BCP 47 language of the original. */
  lang?: "ar" | "he" | "el" | "sa";
  dir?: "rtl" | "ltr";
  translation: string;
  cite: string;
  /** Where the translation comes from, when it is not ours. */
  version?: string;
  href?: string;
}

export const passages: Passage[] = [
  {
    original: "שְׁמַע יִשְׂרָאֵל יְהוָה אֱלֹהֵינוּ יְהוָה אֶחָד",
    lang: "he",
    dir: "rtl",
    translation: "Hear, O Israel: The LORD our God is one LORD.",
    cite: "Deuteronomy 6:4",
    version: "King James Version",
  },
  {
    original: "إِنَّ هَٰذِهِۦٓ أُمَّتُكُمْ أُمَّةً وَٰحِدَةً وَأَنَا۠ رَبُّكُمْ فَٱعْبُدُونِ",
    lang: "ar",
    dir: "rtl",
    translation:
      "Your congregation is but one congregation, and I alone am your Lord; you shall worship Me alone.",
    cite: "Quran 21:92",
    href: verseHref(plainState, 21, 92),
  },
  {
    original: "אֲנִי יְהוָה וְאֵין עוֹד זוּלָתִי אֵין אֱלֹהִים",
    lang: "he",
    dir: "rtl",
    translation: "I am the LORD, and there is none else, there is no God beside me.",
    cite: "Isaiah 45:5",
    version: "King James Version",
  },
  {
    original: "Ἄκουε, Ἰσραήλ, Κύριος ὁ Θεὸς ἡμῶν Κύριος εἷς ἐστιν.",
    lang: "el",
    dir: "ltr",
    translation: "Hear, O Israel; The Lord our God is one Lord.",
    cite: "Mark 12:29",
    version: "King James Version",
  },
  {
    original: "قُلْ هُوَ ٱللَّهُ أَحَدٌ",
    lang: "ar",
    dir: "rtl",
    translation: 'Proclaim, "He is the One and only GOD."',
    cite: "Quran 112:1",
    href: verseHref(plainState, 112, 1),
  },
  {
    original: "एकमेवाद्वितीयम्",
    lang: "sa",
    dir: "ltr",
    translation: "One only, without a second.",
    cite: "Chandogya Upanishad 6.2.1",
  },
];
