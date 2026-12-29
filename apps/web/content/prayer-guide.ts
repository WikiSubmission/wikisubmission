import { CONTACT_PRAYER_RECORDING } from "@ws/db/contract";
import { site } from "@ws/site";

/**
 * How to observe the Contact Prayer, step by step, as the prayer times page teaches it. The steps
 * follow the community's brochure "The Contact Prayers [Salat]" and Dr. Rashad Khalifa's recording
 * Principles of Contact Prayer, whose moments each step opens on. A verse is written "[2:144]" and
 * drawn as a link to it.
 */

/** A stretch of the recording, in whole seconds from its start. */
export interface Clip {
  from: number;
  to: number;
}

/** Words said in the prayer, as they sound, and what they mean. */
export interface Saying {
  words: string;
  meaning: string;
  /** The verse it is, where it is one: "1:1". */
  verse?: string;
}

export interface GuideStep {
  id: string;
  title: string;
  /** One or more paragraphs. */
  body: string[];
  /** Short items said or done in order, where a step has several. */
  list?: string[];
  say?: Saying[];
  clip?: Clip;
}

/** The recording the clips are cut from, in the Library. */
export const PRAYER_RECORDING = {
  title: "Principles of Contact Prayer",
  credit: "Dr. Rashad Khalifa",
  work: `${site.url}${site.library}/work/${CONTACT_PRAYER_RECORDING.slug}`,
  file: `${site.url}/library/file/01a12ce8-951a-74b5-85d5-534b2a969a3c/Principles%20of%20Contact%20Prayer.mp4`,
} as const;

export const PRAYER_GUIDE = {
  title: "How to pray",
  cta: {
    line: "The Contact Prayer, step by step, from the ablution to the closing greeting.",
    action: "Learn how to pray",
    previous: "Previous",
    next: "Next",
    done: "Done",
    /** The way from a step back to the guide's contents. */
    contents: "All steps",
    /** "Step 3 of 8", where a step stands in its part, which the sheet names. */
    place: (n: number, of: number) => `Step ${n} of ${of}`,
  },
  watch: "Watch",
  hide: "Hide video",
  whole: "Watch the whole recording",
  about: {
    title: "What it is",
    short: "About",
    steps: [
      {
        id: "what",
        title: "A prayer five times a day",
        body: [
          "The Contact Prayer (Salat) is a short prayer, observed five times a day at set times, in which you stand, bow, prostrate and sit facing the Kaaba and recite set words to God. It keeps you in contact with God through the day.",
          "It came to us through Abraham [21:73], [22:78], and it is one of the practices of Submission, with the obligatory charity, fasting and pilgrimage.",
        ],
      },
      {
        id: "why",
        title: "Why it matters",
        body: [
          "Each prayer is a meal for the soul: Dawn its breakfast, Noon its lunch, Night its dinner. It is the soul that needs it; God does not.",
        ],
        clip: { from: 877, to: 930 },
      },
    ] satisfies GuideStep[],
  },
  before: {
    title: "Before you pray",
    short: "Prepare",
    steps: [
      {
        id: "times",
        title: "Know the five times",
        body: [
          "There are five Contact Prayers each day: Dawn, Noon, Afternoon, Sunset and Night. Their times for your city are listed above.",
          "The Quran names them in [11:114], [17:78], [2:238] and [24:58].",
        ],
        clip: { from: 275, to: 447 },
      },
      {
        id: "ablution",
        title: "Do the ablution",
        body: [
          "The ablution (wudu) has four steps, given in [5:6]. Say your intention first, in any language. Then:",
        ],
        list: [
          "Wash your face.",
          "Wash your arms to the elbows, right then left.",
          "Wipe your head with wet hands.",
          "Wash your feet to the ankles, right then left.",
        ],
        clip: CONTACT_PRAYER_RECORDING.clips.ablution,
      },
      {
        id: "keeping",
        title: "Keep the ablution",
        body: [
          "One ablution serves several prayers. Going to the bathroom, passing gas or falling asleep ends it, and you do it again before the next prayer.",
          "After sexual intercourse, take a bath or a shower first [4:43]. Where there is no water, touch clean dry soil and wipe your face and hands [5:6].",
        ],
      },
      {
        id: "direction",
        title: "Find a clean place and face the Kaaba",
        body: [
          "Any clean, dry place will do. A prayer rug is not needed.",
          "Face the Kaaba, in the Sacred Mosque [2:144]. Prayer direction, above, gives the bearing from your city.",
        ],
        clip: { from: 2394, to: 2470 },
      },
      {
        id: "intention",
        title: "State your intention",
        body: [
          'In your own language, aloud or silently, say which prayer you are about to observe: "I intend to observe the Dawn Prayer."',
        ],
        clip: CONTACT_PRAYER_RECORDING.clips.intention,
      },
    ] satisfies GuideStep[],
  },
  prayer: {
    title: "The prayer, step by step",
    short: "Pray",
    steps: [
      {
        id: "opening",
        title: "Open the prayer",
        body: [
          "Raise your hands to the sides of your face, palms forward, and say Allahu Akbar as you lower them. You are now in contact with God.",
          "Rest your arms at your sides, or hold your left hand on your stomach with your right hand over it. Either is correct.",
        ],
        say: [{ words: "Allahu Akbar", meaning: "God is great." }],
        clip: CONTACT_PRAYER_RECORDING.clips.opening,
      },
      {
        id: "key",
        title: "Recite The Key",
        body: [
          "Standing, recite Sura 1, The Key (Al-Faatihah), in Arabic. It is all the Arabic the prayer needs. You recite it 17 times a day, so it soon comes by heart.",
        ],
        say: [
          {
            verse: "1:1",
            words: "Bismil laahir rahmaanir raheem",
            meaning: "In the name of God, Most Gracious, Most Merciful.",
          },
          {
            verse: "1:2",
            words: "Al hamdu lillaahi rabbil 'aalameen",
            meaning: "Praise be to God, Lord of the universe.",
          },
          { verse: "1:3", words: "Ar rahmaanir raheem", meaning: "Most Gracious, Most Merciful." },
          { verse: "1:4", words: "Maaliki yawmid deen", meaning: "Master of the Day of Judgment." },
          {
            verse: "1:5",
            words: "Eyyaaka na'budu wa eyyaaka nasta'een",
            meaning: "You alone we worship. You alone we ask for help.",
          },
          {
            verse: "1:6",
            words: "Ehdenas siraatal mustaqeem",
            meaning: "Guide us in the right path,",
          },
          {
            verse: "1:7",
            words: "Siraatal lazeena an'amta 'alayhim, ghayril maghdoobi 'alayhim wa lad daalleen",
            meaning:
              "the path of those You blessed, not of those who have deserved wrath, nor of the strayers.",
          },
        ],
        clip: CONTACT_PRAYER_RECORDING.clips.key,
      },
      {
        id: "bowing",
        title: "Bow",
        body: [
          "Say Allahu Akbar as you bow from the waist, knees straight and hands on your knees, eyes on the floor a little ahead of you (rukoo'). While bowing, say this about three times, silently.",
        ],
        say: [{ words: "Subhaana rabbiyal 'azeem", meaning: "Glory be to my Lord, the Great." }],
        clip: CONTACT_PRAYER_RECORDING.clips.bow,
      },
      {
        id: "rising",
        title: "Stand up",
        body: ["Say this as you rise, and stand for a moment."],
        say: [{ words: "Sami' Allahu liman hamidah", meaning: "God hears those who praise Him." }],
        clip: CONTACT_PRAYER_RECORDING.clips.stand,
      },
      {
        id: "prostration",
        title: "Prostrate twice",
        body: [
          "Say Allahu Akbar as you go down on your knees and place your forehead on the floor (sujood). Say this about three times, silently.",
          "Say Allahu Akbar as you sit up, stay a moment, then say Allahu Akbar and prostrate the same way again. This completes one unit (rak'ah).",
        ],
        say: [{ words: "Subhaana rabbiyal a'laa", meaning: "Glory be to my Lord, the Most High." }],
        clip: CONTACT_PRAYER_RECORDING.clips.prostrate,
      },
      {
        id: "next-unit",
        title: "Stand for the next unit",
        body: [
          "Say Allahu Akbar as you stand up, and do the unit again: The Key, the bow, standing up and the two prostrations.",
        ],
        clip: { from: 4008, to: 4072 },
      },
      {
        id: "witness",
        title: "Sit and bear witness",
        body: [
          "After the second prostration of the second unit, say Allahu Akbar and sit. Say the First Pillar of Submission (the Shahaadah).",
          "In a prayer of three or four units, say Allahu Akbar and stand for the next unit. Sit and say it again after the last unit.",
        ],
        say: [
          {
            words: "Ash-hadu allaa elaaha ellaa Allah, wahdahu laa shareeka lah",
            meaning:
              "I bear witness that there is no god except God. He alone is God; He has no partner.",
          },
        ],
        clip: CONTACT_PRAYER_RECORDING.clips.sit,
      },
      {
        id: "greeting",
        title: "Close with the greeting",
        body: [
          "Still sitting, turn your head to the right and say it, then to the left and say it again. This completes the prayer.",
        ],
        say: [{ words: "Assalaamu 'alaykum", meaning: "Peace be upon you." }],
        clip: CONTACT_PRAYER_RECORDING.clips.close,
      },
    ] satisfies GuideStep[],
  },
  units: {
    title: "How many units",
    short: "Units",
    rows: [
      { prayer: "Dawn", units: 2, clip: { from: 3892, to: 4104 } },
      { prayer: "Noon", units: 4, clip: { from: 4110, to: 4568 } },
      { prayer: "Afternoon", units: 4, clip: null },
      { prayer: "Sunset", units: 3, clip: { from: 4568, to: 4640 } },
      { prayer: "Night", units: 4, clip: null },
    ],
    same: "Same as Noon",
    note: "The Noon, Afternoon and Night Prayers are alike: only the intention differs. Side by side, the units read 24434, which is 19 × 1286.",
  },
  notes: {
    title: "Good to know",
    short: "Notes",
    steps: [
      {
        id: "god-alone",
        title: "God alone",
        body: ["The prayer is for God alone: mention no other name in it [72:18], [20:14]."],
        clip: { from: 2052, to: 2128 },
      },
      {
        id: "tone",
        title: "Your voice",
        body: ["Neither loud nor silent: say the prayer in a moderate tone [17:110]."],
      },
      {
        id: "missed",
        title: "A missed prayer",
        body: [
          "A prayer whose time has passed cannot be made up later. Ask God's forgiveness, and keep the next one.",
        ],
        clip: CONTACT_PRAYER_RECORDING.clips.missed,
      },
      {
        id: "group",
        title: "Praying in a group",
        body: [
          "One person leads and recites The Key aloud. Everyone else follows silently. Joining late, follow the group as it is, then stand after its greeting and make up the units you missed.",
        ],
      },
      {
        id: "friday",
        title: "The Friday prayer",
        body: [
          "On Friday, the Friday prayer takes the place of the Noon Prayer. It is a duty for every Submitter, man and woman: when it is announced, drop all business and go [62:9]. It is better for you, and God makes up whatever you leave.",
          "It is a gathering to know one another and to learn together, so women attend as men do. Dress nicely [7:31], and from the call to prayer to the end of the prayer, mention only the name of God.",
          "The call to prayer is short:",
        ],
        say: [
          {
            words: "Allahu Akbar (four times), La Elaha Ella Allah",
            meaning: "God is great. There is no god except God.",
          },
        ],
        clip: CONTACT_PRAYER_RECORDING.clips.friday,
      },
      {
        id: "friday-sermons",
        title: "The two sermons",
        body: [
          "After the call to prayer, the imam gives two sermons in the language the people understand, translating any Arabic he quotes. The two sermons count for two units, so the prayer that follows has two units instead of four.",
          "Each sermon opens with praise and the First Pillar [3:18], and nothing before it. The first ends by asking everyone to repent, and all sit for about a minute asking God's forgiveness. The second ends with the call to stand, someone says the call to prayer, and the imam leads two units.",
        ],
        say: [
          {
            words: "Al-Hamdu Lillah, La Elaha Ella Allah",
            meaning: "Praise be to God. There is no god except God. (Opens each sermon.)",
          },
          { words: "Tooboo Ela Allah", meaning: "Repent to God. (Ends the first sermon.)" },
          {
            words: "Aqim As-Salat",
            meaning: "Observe the Contact Prayer. (Ends the second sermon.)",
          },
        ],
        clip: { from: 4863, to: 5313 },
      },
    ] satisfies GuideStep[],
  },
} as const;
