// The days of the Daily reading (quran_days), written ahead: one day for everyone, its title,
// cover, passage, study, the verse and reminder the Daily verse sends, and its deck of cards.
//
// The schedule is code, the same every run: one list for every day, woven from the hand-written
// lists below (passages chosen for their subject, topics of worship, and the prophets, peoples and
// commands), with no shape to the week. A date's entry is its day count since TODAY_START, round
// the list. `--plan` prints it for a range and asks nothing.
//
// One request a day writes the rest from the day's own text (the passage with its headings and
// footnotes, or the verses a topic names), and the text decides: a verse cited must exist, a top
// card rests on the day's own verses (a deeper card may go anywhere in the Quran), words a card
// quotes stand word for word in a verse it names, a back says more than its front, and no two
// cards ask the same thing. A card that fails is dropped and said so, its deeper cards with it; a
// day with fewer than six cards left, or whose title, verse, reminder or study fails, is not
// written, and the next run asks again. The request's instructions are the ai_prompts rows
// today-passage, today-topic and today-rules over their defaults (_shared/contract/prompts.ts),
// edited on the dashboard.
//
// The ai service's writer (ai/writers) writes the days in production, a job a date, through
// `writeDay` and `saveDay`. `pnpm db ai:write today` is for trials and `--plan`: it keeps
// .written/today, days.jsonl, one line a day, so a stopped run resumes, and today.sql, every day
// written so far, which loads in one transaction and runs again safely.

import { promptBodies } from "../../_shared/contract/index.ts";
import type { Db } from "../../_shared/db.ts";
import { everyRow, json } from "../../_shared/db.ts";
import { sha256Hex } from "../../_shared/hash.ts";
import { priceOf } from "../models.ts";
import { jsonLit, lit } from "../sql.ts";
import {
  appendLine,
  ask,
  folder,
  pool,
  readDocuments,
  readDraft,
  readJson,
  readLines,
  Tally,
  WRITER,
  writeSql,
} from "./common.ts";
import {
  DASH,
  fold,
  names,
  outsideQuotations,
  plainVerse,
  quotationsIn,
  standsIn,
  type VerseRow,
} from "./quran-text.ts";

/** The first day of the schedule: the first entry of the list falls on it. */
export const TODAY_START = "2026-11-23";
/**
 * Which words the days were written with, kept on each row. Bump it when a default prompt or the
 * request around it changes; a prompt changed on the dashboard adds its own hash (`promptVersion`).
 */
export const TODAY_PROMPT_VERSION = "today-10";
/** How many days a run writes at once. */
const WIDTH = 4;
/** The longest passage a topic day names or a reading runs, in verses. */
export const LONGEST_PASSAGE = 40;

// ---------------------------------------------------------------------------------------------
// The schedule

/** A passage day reads one passage chosen for its subject; a topic day, a subject across the Quran. */
export type DayKind = "passage" | "topic";

/** An entry of the list, written by hand: a passage chosen for its subject, or a topic. */
export interface Entry {
  key: string;
  kind: DayKind;
  /** A working title, which the model may better. */
  name: string;
  /** What the day covers, for the model. */
  about: string;
  /** A topic's words and names whose verses and footnotes bear on it, matched whole, accents and case aside. */
  terms: string[];
  /** Passages that tell of it, first verse to last, always shown whole; a passage day's one. */
  passages: Array<[string, string]>;
  /** Appendices of the translation that explain it, shown in part. */
  appendices?: number[];
}

/**
 * A table of entries, a line an entry: key | working title | what it covers | terms | passages |
 * appendices, the terms and appendices listed with commas and the passages as "2:238 to 239", or
 * "102:1 to 104:9" across suras.
 */
export function entriesOf(kind: DayKind, table: string): Entry[] {
  return table
    .trim()
    .split("\n")
    .map((line) => {
      const [key = "", name = "", about = "", terms = "", passages = "", appendices = ""] = line
        .split("|")
        .map((x) => x.trim());
      const list = (x: string) =>
        x
          .split(",")
          .map((y) => y.trim())
          .filter(Boolean);
      return {
        key,
        kind,
        name,
        about,
        terms: list(terms),
        passages: list(passages).map((p) => {
          const m = p.match(/^(\d+):(\d+)(?: to (?:(\d+):)?(\d+))?$/);
          if (!m) throw new Error(`entry ${key}: "${p}" is not a passage`);
          const [, sura = "", first = "", toSura, last] = m;
          return [`${sura}:${first}`, `${toSura ?? sura}:${last ?? first}`] as [string, string];
        }),
        ...(appendices ? { appendices: list(appendices).map(Number) } : {}),
      };
    });
}

/** Passages chosen for their subject, each read whole on its day, in an order mixed by hand. */
export const PASSAGES: Entry[] = entriesOf(
  "passage",
  `
throne-verse | The Throne verse | God, the Living, the Eternal, whose dominion encompasses the heavens and the earth; no compulsion in religion; and Abraham shown how God revives the dead. | | 2:254 to 260
steep-path | The steep path | The human being, created to strive, and the steep path: freeing a slave, feeding the hungry, being among the believers. | | 90:1 to 20
light-verse | The light verse | God is the light of the heavens and the earth, and the works of the disbelievers are a mirage. | | 24:35 to 40
cain-abel | The two sons of Adam | One son of Adam kills his brother, and whoever kills one person is as if he killed all the people. | | 5:27 to 32
thinkers | Those who reflect | The creation of the heavens and the earth as signs for those who think, and their prayer. | | 3:190 to 200
he-frowned | He frowned | The prophet turns from a blind man who came seeking, and what the human being owes his Creator. | | 80:1 to 42
good-word | The good word | A good word is like a good tree, its root firm and its branches in the sky; God's blessings cannot be counted. | | 14:24 to 34
the-town | The town and its messengers | Messengers sent to a town, and the man who came running to tell his people to follow them. | | 36:13 to 32
keys-unseen | The keys of the future | With God are the keys of the future; He knows every leaf that falls, and He takes the souls at night. | | 6:59 to 73
hoarding | Hoarding and the afternoon | Distracted by hoarding until the grave; the human being is in loss but for those who believe and work righteousness. | | 102:1 to 104:9
greatest-losers | The greatest losers | Those whose works are lost while they think they do good, and the words of God that the oceans could not exhaust. | | 18:103 to 110
signs-nature | The seed and the stars | God splits the seed and the date pit, made the stars for guidance, and no vision can encompass Him. | | 6:95 to 103
the-soul | The soul | By the soul and the One who perfected it: whoever purifies it succeeds, whoever corrupts it fails. | | 91:1 to 10
the-ditch | The people of the ditch | Believers burned for their belief, and God, the witness of all things. | | 85:1 to 22
dead-ask-return | The dead ask to return | At death the disbeliever asks to be sent back to do good; the trumpet is blown and the scales are set. | | 23:99 to 118
gracious | The Most Gracious | The Most Gracious taught the Quran and created the human being; which of your Lord's marvels can you deny? | | 55:1 to 45
two-paths | Two paths | The one who gives and reveres, and the one who is stingy: each is eased toward the path he chooses. | | 92:1 to 21
spider | The spider's house | Allies besides God are as weak as the spider's house; recite the scripture and observe the prayers. | | 29:41 to 51
hypocrites | The hypocrites | The hypocrites who swear they believe, and the warning not to be distracted by money and children. | | 63:1 to 11
this-life | The play of this life | This life is play and vanity, like rain whose plants turn yellow; race toward forgiveness. | | 57:20 to 25
first-revelation | Read | The first words revealed, the human being who transgresses when he feels rich, and the one who forbids prayer. | | 96:1 to 19
stages-life | From dust to the Hour | The stages of the human being from dust to old age, and the earth revived as proof of the resurrection. | | 22:1 to 7
abrahams-scrolls | The scrolls of Abraham and Moses | No soul bears another's burden, the human being gets only what he strives for, and God is the One who makes laugh and weep. | | 53:33 to 62
believers-traits | What lasts | What God has is better and lasting for those who believe, avoid gross sins, forgive, consult and repel evil. | | 42:36 to 43
bones | Who revives the bones | The human being who asks who will revive rotted bones, answered by the One who created him the first time. | | 36:65 to 83
woman-argued | The woman who argued | God hears the woman who argued about her husband, and those who whisper in secret; make room in the assemblies. | | 58:1 to 13
cheaters | The cheaters | Woe to those who cheat the measure; the record of the wicked and of the righteous. | | 83:1 to 28
believers-manners | Manners among believers | Do not raise your voices above the messenger's, check news before acting on it, and reconcile believers who fight. | | 49:1 to 10
inevitable | The inevitable | The Hour that cannot be denied, and each given his record in his right or left hand. | | 69:13 to 37
quran-sent-down | The revelation and the poets | The Quran sent down in clear Arabic on the heart of the messenger, and the poets followed by those astray. | | 26:192 to 227
tested | Tested | People will not be left to say they believe without being tested; a person is told to honor parents, but not to obey them in idol worship. | | 29:1 to 11
sheba-dam | The dam of Sheba | A people given gardens on either side, who turned away and lost them in the flood. | | 34:15 to 21
without-purpose | Left without purpose | By the blaming soul: does the human being think his bones will not be put together, or that he will be left without purpose? | | 75:1 to 40
nature-signs | Among His signs | Glorify God at evening and morning; among His signs are your creation, your spouses, your languages and colors. | | 30:17 to 27
poor-and-rich | The poor and the Rich | You are the ones who need God, and He is the Rich; no soul bears another's burden, and the blind and the seer are not equal. | | 35:15 to 26
night-destiny | The blessed night | The Quran revealed in a blessed night, and the smoke that will come. | | 44:1 to 16
pen | The pen | By the pen: the messenger is of great character; do not obey the swearer who slanders. | | 68:1 to 16
clear-proof | The clear proof | The clear proof that came, and the religion: to worship God alone, devoting the religion to Him. | | 98:1 to 8
great-blow | The great blow | The great blow, the one who transgressed and the one who feared standing before his Lord, and those who ask when the Hour will be. | | 79:34 to 46
gallopers | The gallopers | The human being is unappreciative of his Lord and loves wealth, until what is in the graves is brought out. | | 100:1 to 11
three-kinds | Three kinds of people | The righteous, the disbelievers and the hypocrites, and the challenge to produce one sura like it. | | 2:1 to 29
night-visitor | The night visitor | Every soul has a guardian over it; the human being, created from a gushing fluid, will be brought back. | | 86:1 to 17
divorce | Divorce | The interim before a divorce is final, reconciliation, provision and kindness at parting. | | 2:226 to 237
scriptures | The Torah, the Gospel and the Quran | Each scripture confirming the one before it, judging by what God revealed, and each community given its own law. | | 5:44 to 50
best-community | Hold fast together | Hold fast to God's rope and do not be divided; the best community, advocating righteousness. | | 3:102 to 115
love-of-world | What people love | The love of women, children and gold made to seem good, and what is better with their Lord. | | 3:14 to 22
oaths | Keeping covenants | Fulfill God's covenant and do not break oaths; whoever works righteousness, male or female, is given a good life. | | 16:91 to 97
human-wealth | The human being and wealth | When tested with provision he says his Lord has honored or humiliated him; the content soul returns to its Lord. | | 89:15 to 30
blessings-cattle | Bees, milk and fruit | God's provision in the rain, the cattle's milk, the fruits of the vine and the bee. | | 16:65 to 74
deeds-record | Each one's record | Each person's record is bound to his neck; no soul bears another's burden. | | 17:9 to 21
one-rank | In one rank | Why say what you do not do? God loves those who strive in His cause in one rank; be God's supporters. | | 61:1 to 14
instinct | The natural instinct | Devote yourself to the religion of strict monotheism, the instinct God created people with; do not divide into sects. | | 30:28 to 40
sky-built | The sky and its maker | God built the sky and spread the earth; He created the jinns and humans to worship Him alone. | | 51:47 to 60
multiple-meanings | The straightforward and the multiple-meaning | The scripture's clear verses and its multiple-meaning ones, and those who seek to twist them. | | 3:1 to 13
who-would-provide | Who would provide | He knows the secret and the open; who would provide if He withheld His provision, or bring water if it sank away? | | 67:12 to 30
who-else | Who else | Who created the heavens and the earth, who answers the distressed, who guides in the darkness? | | 27:59 to 75
repel-evil | Repel evil with good | Those who say their Lord is God and stand firm, the counsel to repel evil with good, and the sun and moon as signs. | | 41:30 to 39
grave-sins | Do not covet | Do not consume each other's money unjustly, avoid the gross sins, and do not covet what God gave others. | | 4:29 to 36
those-who-know | Those who know | Are those who know equal to those who do not? God's earth is spacious, the steadfast are paid without limit, and the best follow the best. | | 39:9 to 20
`,
);

/** Topics of worship: the practices, and how a person stands before God. */
export const WORSHIP_TOPICS: Entry[] = entriesOf(
  "topic",
  `
contact-prayers | The Contact Prayers | The five daily Contact Prayers: their times, the ablution, and what they guard against. | Contact Prayer, Contact Prayers, Salat, ablution | 2:238 to 239, 4:101 to 103, 5:6, 11:114, 17:78 to 79, 29:45, 20:14 | 15
zakat | Zakat | The obligatory charity: who receives it, when it is due, and why it purifies. | Zakat, obligatory charity | 6:141, 2:177, 9:60, 30:39, 23:1 to 4 | 15
fasting | Fasting | The month of fasting: who fasts, its nights, and its purpose. | fast, fasting, Ramadan | 2:183 to 187 | 15
hajj | Hajj | The pilgrimage to Mecca: its months, its rites, Safa and Marwah, 'Arafaat, and its purpose. | Hajj, pilgrimage, Umrah, Safa, Marwah, Arafaat | 2:196 to 203, 22:26 to 37, 3:96 to 97, 2:158 | 15
remembering-god | Remembering God | Commemorating God often: in prayer, in the heart, at all times. | commemorate, commemorating, commemoration, remembrance | 33:41 to 43, 13:28 to 29, 2:152, 62:9 to 10, 63:9
god-alone | God alone | Worshiping God alone: the first commandment, idol worship and why it is never forgiven if maintained until death. | GOD alone, idol worship, idol worshipers, idols | 112:1 to 4, 39:36 to 45, 4:48, 6:22 to 24, 17:46 | 27
supplication | Calling on God | God hears and answers those who call on Him. | implore, imploring, call upon Me, respond | 2:186, 40:60, 7:55 to 56, 27:62
repentance | Repentance | Turning back to God, and His forgiveness of those who repent. | repent, repents, repented, repentance, forgiveness | 39:53 to 55, 4:17 to 18, 66:8, 25:70 to 71
patience | Patience | Steadfastness through trials, and what God promises the steadfast. | patience, patient, steadfast, steadfastly, steadfastness | 2:153 to 157, 103:1 to 3, 39:10
charity | Giving in God's cause | Charity beyond the Zakat: giving in secret and openly, without reminders or insult. | charity, charities, spend in the cause | 2:261 to 274, 57:7 to 11, 64:16 to 17
trust | Trust in God | Relying on God alone, who suffices. | trust in GOD, trust in Him, trusts in GOD, sufficient | 65:2 to 3, 3:159 to 160, 8:2 to 4, 14:11 to 12
appreciation | Appreciating God | Being appreciative of God's blessings, and what He gives the appreciative. | appreciative, appreciate, thank, thankful | 14:7, 31:12, 16:114 to 121, 2:152
reading-the-quran | Reading the Quran | Reciting the Quran, at night and at dawn, and listening when it is read. | recite, recitation, read the Quran | 73:1 to 8, 73:20, 17:45 to 46, 16:98 to 100, 7:204 to 206 | 3
masjids | The masjids | The masjids of God and those who keep them, and the Sacred Masjid. | masjid, masjids, Sacred Masjid | 9:17 to 18, 72:18, 2:142 to 150, 24:36 to 38
believers | The successful believers | What marks the believers who succeed. | successful, succeed | 23:1 to 11, 25:63 to 77, 70:19 to 35, 8:2 to 4
glorifying-god | Glorifying God | Everything in the heavens and the earth glorifies God. | glorify, glorifies, glorifying, praise | 17:44, 57:1 to 6, 59:22 to 24, 87:1 to 5 | 6
reverence | Reverence | Reverencing God, and what it brings in this life and the next. | reverence, reverent, reverences | 2:2 to 5, 3:133 to 136, 65:2 to 5
abrahams-religion | The religion of Abraham | Submission, the religion of Abraham, and its practices given through him. | Abraham, Submission, Submitter, Submitters | 2:127 to 136, 22:78, 16:120 to 123, 3:67 to 68, 3:19, 3:85 | 9
god-is-near | God is near | God is closer than the jugular vein, and hears every call. | near, nearer, jugular | 50:16, 2:186, 56:85, 58:7
gods-mercy | God's mercy | God's mercy, which encompasses all things. | mercy, Most Merciful | 7:156, 6:12, 6:54, 39:53, 1:1 to 7
`,
);

/** Topics of the prophets and peoples, the Hereafter, God, the code and the commands. */
export const SUBJECT_TOPICS: Entry[] = entriesOf(
  "topic",
  `
adam | Adam and Satan | Adam's creation, the angels' prostration, Satan's refusal and the fall from Paradise. | Adam | 2:30 to 39, 7:11 to 27, 20:115 to 123, 38:71 to 85 | 7
noah | Noah and the ark | Noah's long call to his people, the ark and the flood. | Noah, ark, flood | 11:25 to 49, 71:1 to 28, 23:23 to 30
resurrection | The Day of Resurrection | The end of the world and the day everyone is raised and judged. | Resurrection, Day of Judgment | 81:1 to 14, 82:1 to 19, 99:1 to 8, 101:1 to 11, 39:67 to 75 | 11, 25
abraham-idols | Abraham and the idols | Abraham's search for God and the idols he broke. | Abraham, idols, Ãzer | 6:74 to 83, 21:51 to 73, 26:69 to 89, 37:83 to 98 | 9
god-names | God's most beautiful names | The names and attributes of God. | names, Most Gracious, Omniscient, Omnipotent | 59:22 to 24, 17:110 to 111, 7:180, 20:8, 2:255 | 6
abraham-sacrifice | Abraham and his son | Abraham's dream of sacrificing his son, and the Kaaba they raised. | Abraham, Ismail, sacrifice | 37:99 to 113, 2:124 to 129, 14:35 to 41 | 9
lot | Lot and his people | Lot's warning to his people, their sin and their end. | Lot | 11:77 to 83, 15:57 to 77, 26:160 to 175, 29:28 to 35
paradise | Paradise | Heaven as the Quran describes it, and who enters. | Paradise, Heaven | 55:46 to 78, 56:10 to 40, 76:5 to 22, 47:15 | 5
joseph | Joseph | Joseph's dream, his brothers, Egypt, prison and his reunion with his family. | Joseph | 12:4 to 21, 12:22 to 35, 12:54 to 57, 12:88 to 101
code-19 | The code 19 | The Quran's mathematical code over the number 19, one of the great miracles. | nineteen, 19, mathematical, miracle | 74:1 to 56, 72:28, 15:9 | 1
moses-pharaoh | Moses and Pharaoh | Moses and Aaron sent to Pharaoh, the magicians and their belief. | Moses, Pharaoh | 20:24 to 73, 26:10 to 51, 7:103 to 126
hell | Hell | Hell as the Quran describes it, and who chooses it. | Hell, Hellfire | 56:41 to 56, 67:6 to 11, 40:47 to 50, 78:21 to 30 | 5
exodus | The Exodus | The Children of Israel leave Egypt, the sea parts and Pharaoh drowns. | Moses, sea, Pharaoh | 26:52 to 68, 20:77 to 79, 10:88 to 92, 7:130 to 137
commandments | The commandments | God's commandments, set out together. | commandments, enjoined | 6:151 to 153, 17:22 to 39
moses-early | Moses in Midyan | Moses' birth, his upbringing in Pharaoh's house, his flight and his marriage in Midyan. | Moses, Midyan | 28:3 to 28, 20:37 to 40
parents | Honoring parents | Kindness to one's parents, and its limits. | parents | 17:23 to 25, 31:14 to 15, 46:15 to 18, 29:8
tuwa | Moses at Tuwã | God speaks to Moses at the holy valley, and sends him with the staff and the hand. | Tuwã, Sinai | 20:9 to 36, 28:29 to 35, 79:15 to 26
covenant | The Messenger of the Covenant | The covenant the prophets made, and the messenger who confirms the scripture. | covenant, messenger | 3:81 to 82, 33:7 to 8, 5:19, 72:26 to 28 | 2
golden-calf | The golden calf | The Children of Israel worship the calf while Moses is away. | calf, Samarian | 20:83 to 98, 7:148 to 156, 2:51 to 54
food | What God prohibited to eat | The four prohibited meats, and the lawful good things. | prohibited, carrion, pork | 6:118 to 121, 6:145 to 146, 2:172 to 173, 5:3 to 5, 16:114 to 116 | 16
wise-man | Moses and the wise man | Moses follows a servant of God and learns patience. | Moses, patience | 18:60 to 82
quran-complete | The Quran, complete | The Quran is complete, perfect and fully detailed, and needs no other source. | complete, fully detailed, Hadith | 6:19, 6:112 to 116, 45:6, 31:6, 12:111 | 18, 19
heifer | The heifer | The Children of Israel are told to sacrifice a heifer. | heifer | 2:67 to 74
death | Death | Death, the two deaths and two lives, and how the righteous pass on. | death, die, dies | 2:28, 40:11, 56:83 to 96, 16:32, 36:26 to 27, 44:56 | 17
david | David and Goliath | Saul's army, Goliath, and David, given kingship and wisdom. | David, Saul, Goliath | 2:246 to 251, 38:17 to 26, 21:78 to 80, 34:10 to 11
intoxicants | Intoxicants and gambling | Why intoxicants and gambling are prohibited. | intoxicants, gambling | 5:90 to 91, 2:219, 4:43 | 35
solomon | Solomon and the queen of Sheba | Solomon's kingdom, the ants, the hoopoe and the queen of Sheba. | Solomon, Sheba | 27:15 to 44, 38:30 to 40, 34:12 to 14, 21:81 to 82
justice | Justice | Standing for justice, even against oneself and one's kin. | justice, equitable, witness | 4:135, 5:8, 16:90, 4:58
jonah | Jonah | Jonah leaves in anger, is swallowed and calls on God from the darkness. | Jonah, fish | 37:139 to 148, 21:87 to 88, 68:48 to 50, 10:98
orphans | The orphans | Caring for the orphans and their property. | orphan, orphans | 4:2 to 10, 93:6 to 11, 107:1 to 7, 17:34
job | Job | Job's adversity, his patience and its reward. | Job, adversity | 38:41 to 44, 21:83 to 84
creation | The creation | How God created the heavens, the earth and the human being. | created, creation, six days | 41:9 to 12, 21:30 to 33, 79:27 to 33, 23:12 to 16 | 31
mary | Mary | Mary, chosen above the women of the world, and the birth of Jesus. | Mary | 3:35 to 47, 19:16 to 34, 66:12
usury | Usury | Why usury is prohibited and what God does to it. | usury | 2:275 to 281, 3:130, 30:39
jesus | Jesus | Jesus, his miracles, his message, and what became of him. | Jesus, Messiah | 3:45 to 59, 5:110 to 118, 19:29 to 36, 4:157 to 159, 61:6 | 22
speech | Guarding the tongue | Ridicule, suspicion, backbiting and rumors. | ridicule, backbite, suspicion, rumors | 49:11 to 13, 24:11 to 20, 33:70 to 71, 17:53
zachariah | Zachariah and John | Zachariah's prayer for a son and the birth of John. | Zachariah, John | 19:2 to 15, 3:37 to 41, 21:89 to 90
no-compulsion | No compulsion in religion | Faith is chosen freely; there is no compulsion in religion. | compulsion, freedom | 2:256, 10:99 to 100, 18:29, 109:1 to 6
hood | Hood and 'Ãd | Hood's message to 'Ãd, and their end. | Hood, 'Ãd | 11:50 to 60, 26:123 to 140, 46:21 to 26, 7:65 to 72
peace | Peace and fighting | Fighting only those who attack, and peace with those who seek it. | peace, aggression, aggressors | 2:190 to 194, 60:8 to 9, 8:61, 4:90
saleh | Saleh and Thamood | Saleh, the camel of God, and the people who slaughtered it. | Sãleh, Thamûd, Thamood, camel | 11:61 to 68, 26:141 to 159, 91:11 to 15, 7:73 to 79
marriage | Marriage | Marriage as tranquility and mercy, and its rights. | marriage, marry, spouse, spouses | 30:21, 4:1 to 4, 4:19 to 25, 2:221 | 30
shuaib | Shu'aib and Midyan | Shu'aib's call to give full measure, and Midyan's end. | Shu'aib, Midyan | 11:84 to 95, 26:176 to 191, 7:85 to 93
modesty | Modesty | Modesty in dress and gaze, for men and women. | modest, modesty, chaste, garments | 24:30 to 31, 33:59, 7:26 | 34
luqman | Luqmãn's advice | The wise Luqmãn's advice to his son. | Luqmãn | 31:12 to 19
nations | The nations before us | The generations destroyed for rejecting their messengers. | destroyed, generations | 54:9 to 42, 69:4 to 12, 89:6 to 14
zul-qarnain | Zul-Qarnain | The king who travelled east and west and built the barrier against Gog and Magog. | Zul-Qarnain, Gog, Magog | 18:83 to 98, 21:96 to 97
jinns | The jinns | The jinns, who heard the Quran and believed, and their role. | jinns, jinn | 72:1 to 15, 46:29 to 32, 55:15, 51:56
cave | The people of the cave | The young believers who slept in the cave for years. | cave | 18:9 to 26
angels | The angels | The angels, their work and their prostration before Adam. | angels | 2:30 to 34, 35:1, 66:6, 50:17 to 18
muhammad | Muhammad | Muhammad, the final prophet, and what God told him. | Muhammad, prophet | 33:40, 93:1 to 11, 94:1 to 8, 48:29, 3:144 | 12
satan | Satan's plan | Satan's vow to mislead, and his power only over those who follow him. | Satan, devil | 7:11 to 22, 15:28 to 44, 17:61 to 65, 14:22 | 21
pharaohs-believer | The believer in Pharaoh's house | A believer of Pharaoh's people speaks up for Moses. | Pharaoh | 40:28 to 45
plagues | Pharaoh's plagues | The signs sent on Pharaoh's people. | locusts, lice, frogs, blood | 7:130 to 137, 17:101 to 103
qaroon | Qãroon | The rich man of Moses' people whose wealth could not save him. | Qãroon | 28:76 to 82
sabbath | The Sabbath breakers | The town by the sea that broke the Sabbath. | Sabbath | 7:163 to 166, 2:65 to 66
gardens | The owners of the garden | Gardens lost to greed and pride. | garden, gardens | 68:17 to 33, 18:32 to 44
why-created | Why we are here | The great feud, the covenant before creation, and the test of this life. | feud, covenant, test | 38:69 to 88, 33:72, 7:172 to 173 | 7
elephant | The elephant and Quraish | The army of the elephant, and God's provision for Quraish. | elephant, Quraish | 105:1 to 5, 106:1 to 4
purgatory | The Purgatory | Those who are neither in Heaven nor in Hell, and what they say. | Purgatory | 7:44 to 51
`,
);

const suraOf = (key: string) => Number(key.split(":")[0]);

/** The suras an entry's passages read, each once, in order. */
export function surasOf(entry: Entry): number[] {
  const out = new Set<number>();
  for (const [from, to] of entry.passages) {
    for (let s = suraOf(from); s <= suraOf(to); s++) out.add(s);
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * The lists woven into one, each entry placed at its share of its own list's length, so the
 * lists run side by side evenly and each in its own order. Then neighbors are kept apart, the last
 * day beside the first since the list starts over: an entry that shares a sura with a neighbor,
 * or is a topic of the same list, trades places with the next entry after it that fits in its
 * place while it fits in that one's.
 */
export function weave(lists: Entry[][]): Entry[] {
  type Placed = { entry: Entry; list: number; at: number; suras: number[] };
  const days: Placed[] = lists
    .flatMap((entries, list) =>
      entries.map((entry, i) => ({
        entry,
        list,
        at: (i + 0.5) / entries.length,
        suras: surasOf(entry),
      })),
    )
    .sort((a, b) => a.at - b.at || a.list - b.list);
  const n = days.length;
  const clash = (a: Placed, b: Placed) =>
    (a.entry.kind === "topic" && a.list === b.list) || a.suras.some((s) => b.suras.includes(s));
  const day = (i: number) => days[((i % n) + n) % n] as Placed;
  const fits = (i: number) => !clash(day(i - 1), day(i)) && !clash(day(i), day(i + 1));
  const swap = (i: number, j: number) => {
    [days[i], days[j]] = [day(j), day(i)];
  };
  for (let pass = 0; pass < n; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      if (fits(i)) continue;
      for (let k = 1; k < n; k++) {
        const j = (i + k) % n;
        swap(i, j);
        if (fits(i) && fits(j)) {
          moved = true;
          break;
        }
        swap(i, j);
      }
    }
    if (!moved) break;
  }
  return days.map((x) => x.entry);
}

/** Every day's entry, in order: the list starts over once every entry has had its day. */
export const SCHEDULE: Entry[] = weave([PASSAGES, WORSHIP_TOPICS, SUBJECT_TOPICS]);

const DAY_MS = 86_400_000;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const addDays = (date: string, n: number) =>
  new Date(at(date) + n * DAY_MS).toISOString().slice(0, 10);

/** How many days a date is after the schedule's first. */
export function dayNumber(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(at(date))) {
    throw new Error(`${date} is not a date (YYYY-MM-DD)`);
  }
  const n = Math.round((at(date) - at(TODAY_START)) / DAY_MS);
  if (n < 0) {
    throw new Error(`${date} is before the schedule starts (${TODAY_START})`);
  }
  return n;
}

/** What a date reads: its entry of the list, and the unit a run keeps it under. */
export interface Plan {
  date: string;
  kind: DayKind;
  entry: Entry;
  unit: string;
}

/** A date reading an entry. */
export function planFor(date: string, entry: Entry): Plan {
  const [from, to] = entry.passages[0] ?? ["", ""];
  return {
    date,
    kind: entry.kind,
    entry,
    unit: entry.kind === "passage" ? `passage ${from} to ${to}` : `topic ${entry.key}`,
  };
}

/** A date's place in the schedule: its day number since the start, round the list. */
export function planOf(date: string): Plan {
  return planFor(date, SCHEDULE[dayNumber(date) % SCHEDULE.length] as Entry);
}

/** A passage day's passage, first verse to last; a topic day names its own. */
export const passageOf = (plan: Plan): [string, string] | null =>
  plan.kind === "passage" ? (plan.entry.passages[0] ?? null) : null;

// ---------------------------------------------------------------------------------------------
// The Quran as the day reads it

export interface Book {
  /** Every numbered verse, in order, as the translation has it (footnote marks and all). */
  rows: VerseRow[];
  at: Map<string, number>;
  /** Each verse plain: no footnote marks, single spaces. */
  plain: Map<string, string>;
  headings: Map<string, string>;
  notes: Map<string, string>;
  titles: Map<number, string>;
  /** The verses with a note of their own, which the Daily verse's overview shows. */
  noted: Set<string>;
  appendices: Map<number, string>;
}

export function bookOf({
  rows,
  headings,
  notes,
  titles,
  noted,
  appendices = new Map(),
}: {
  rows: VerseRow[];
  headings: Map<string, string>;
  notes: Map<string, string>;
  titles: Map<number, string>;
  noted: Set<string>;
  appendices?: Map<number, string>;
}): Book {
  const numbered = rows.filter((r) => r.verse > 0);
  const plain = new Map(numbered.map((r) => [r.key, plainVerse(r.text)]));
  return {
    rows: numbered,
    at: new Map(numbered.map((r, i) => [r.key, i])),
    plain,
    headings,
    notes,
    titles,
    noted,
    appendices,
  };
}

export async function readBook(db: Db): Promise<Book> {
  const [chapters, rows, headings, footnotes, noted, documents] = await Promise.all([
    everyRow((a, b) =>
      db
        .from("quran_chapters")
        .select("chapter_number, title_english")
        .order("chapter_number")
        .range(a, b),
    ),
    everyRow((a, b) =>
      db
        .from("quran_verses")
        .select("verse_id, chapter_number, verse_number, english")
        .order("verse_index")
        .range(a, b),
    ),
    everyRow((a, b) => db.from("quran_subtitles").select("verse_id, english").range(a, b)),
    everyRow((a, b) => db.from("quran_footnotes").select("verse_id, english").range(a, b)),
    everyRow((a, b) => db.from("quran_verse_notes").select("verse_id").range(a, b)),
    readDocuments(db),
  ]);
  return bookOf({
    rows: rows.map((r) => ({
      key: r.verse_id,
      sura: r.chapter_number,
      verse: r.verse_number,
      text: r.english,
    })),
    headings: new Map(headings.map((h) => [h.verse_id, plainVerse(h.english)])),
    notes: new Map(
      footnotes.map((f) => [f.verse_id, plainVerse(f.english).replace(/^\d+:\d+(-\d+)?\s*/, "")]),
    ),
    titles: new Map(chapters.map((c) => [c.chapter_number, c.title_english])),
    noted: new Set(noted.map((n) => n.verse_id)),
    appendices: new Map(documents.filter((d) => d.number > 0).map((d) => [d.number, d.text])),
  });
}

/** The keys from one verse to another, in order, or none when either is not a verse. */
export function keysBetween(book: Book, from: string, to: string): string[] {
  const a = book.at.get(from);
  const b = book.at.get(to);
  if (a === undefined || b === undefined || b < a) return [];
  return book.rows.slice(a, b + 1).map((r) => r.key);
}

/** Verses as the model reads them: each sura named once, its headings and footnotes in place. */
export function textOf(book: Book, keys: string[]): string {
  const lines: string[] = [];
  let sura = 0;
  for (const key of keys) {
    const row = book.rows[book.at.get(key) ?? -1];
    if (!row) continue;
    if (row.sura !== sura) {
      sura = row.sura;
      lines.push(`Sura ${sura}: ${book.titles.get(sura) ?? ""}`);
    }
    const heading = book.headings.get(key);
    if (heading) lines.push(`[Heading: ${heading}]`);
    lines.push(`${key} ${book.plain.get(key)}`);
    const note = book.notes.get(key);
    if (note) lines.push(`[Footnote to ${key}: ${note.slice(0, 600)}]`);
  }
  return lines.join("\n");
}

/** About how many verses a topic day reads. */
export const TOPIC_VERSES = 300;

/** The verses of an entry's own passages, each once, in the order the entry lists them. */
export function passageKeys(book: Book, entry: Entry): string[] {
  const keys = new Set<string>();
  for (const [from, to] of entry.passages) {
    for (const k of keysBetween(book, from, to)) {
      keys.add(k);
    }
  }
  return [...keys];
}

/**
 * A topic's verses: its passages whole, then the verses whose text or footnote names one of its
 * terms, taken evenly through the Quran to about TOPIC_VERSES in all, in reading order.
 */
export function topicKeys(book: Book, topic: Entry): string[] {
  const fixed = new Set(passageKeys(book, topic));
  const hits = book.rows
    .map((r) => r.key)
    .filter(
      (k) =>
        !fixed.has(k) &&
        topic.terms.some(
          (t) => names(book.plain.get(k) ?? "", t) || names(book.notes.get(k) ?? "", t),
        ),
    );
  const room = Math.max(0, TOPIC_VERSES - fixed.size);
  const step = Math.max(1, Math.ceil(hits.length / Math.max(1, room)));
  const taken = hits.filter((_, i) => i % step === 0).slice(0, room);
  return [...fixed, ...taken].sort((a, b) => (book.at.get(a) ?? 0) - (book.at.get(b) ?? 0));
}

// ---------------------------------------------------------------------------------------------
// The request

/** What a day's request reads: the day's own verses and appendices, and the request itself. */
export interface Context {
  plan: Plan;
  /** The day's verses: the passage, or the topic's. Its verse, quotes and top cards come from these. */
  within: string[];
  /** The appendices shown, by number. */
  appendices: number[];
  prompt: string;
}

/** The longest part of an appendix a topic day reads. */
const APPENDIX_CHARS = 8000;

export function contextOf(
  book: Book,
  plan: Plan,
  {
    prompts = todayPrompts(),
    note = "",
  }: {
    prompts?: TodayPrompts;
    note?: string;
  } = {},
): Context {
  const within =
    plan.kind === "passage" ? passageKeys(book, plan.entry) : topicKeys(book, plan.entry);
  const appendices =
    plan.kind === "topic"
      ? (plan.entry.appendices ?? []).filter((n) => book.appendices.has(n))
      : [];
  return {
    plan,
    within,
    appendices,
    prompt: dayPrompt(book, plan, within, appendices, prompts, note),
  };
}

/**
 * The verse of the day: complete in itself, read alone in a notification and on a card, never
 * past forty words, since a longer one stretches the card's row past its neighbor. A shorter verse
 * than fifteen words is taken only on a day whose verses hold none of that length (Sura 1's).
 */
export const VERSE_WORDS: [number, number] = [15, 40];
const SHORTEST_VERSE = 5;
/** A verse that reads alone: a sentence's start to a sentence's end. */
const whole = (text: string) => /^["'“‘(]*[A-Z]/.test(text) && /[.?!]["'”’)]*$/.test(text);
export const MAX_THEME = 40;
export const MAX_HEADING = 50;
export const REMINDER_LENGTH: [number, number] = [40, 180];
/** The study's paragraphs as day_study_ok holds them: how many and how long each. */
export const STUDY_PARAGRAPHS: [number, number] = [2, 6];
export const PARAGRAPH_LENGTH: [number, number] = [40, 900];
/** The most verses the study quotes. */
export const STUDY_QUOTES = 3;
/** The most readings the study sends a reader on to, and how long the line on each runs. */
export const FURTHER = 3;
export const WHY_LENGTH: [number, number] = [20, 140];
/** How many cards a day holds: as many as its reading bears, the model's to choose within these. */
export const CARDS: [number, number] = [6, 10];
/** How many verses a card rests on, and how many deeper cards it may lead to. */
export const CARD_VERSES: [number, number] = [1, 3];
export const DEEPER = 2;
/** How long a card's front and back run, in characters, as day_card_ok holds them. */
export const FRONT_LENGTH: [number, number] = [10, 160];
export const BACK_LENGTH: [number, number] = [20, 320];

/** The prompts a day is written with, by kind, and the rules every day keeps. */
export interface TodayPrompts {
  passage: string;
  topic: string;
  rules: string;
}

/** The ai_prompts rows the days are written with. */
export const TODAY_PROMPT_IDS = ["today-passage", "today-topic", "today-rules"] as const;

/** The prompts from ai_prompts rows over the code's defaults; no rows, the defaults. */
export function todayPrompts(
  rows: ReadonlyArray<{ id: string; body: string | null }> = [],
): TodayPrompts {
  const bodies = promptBodies(rows);
  return {
    passage: bodies["today-passage"],
    topic: bodies["today-topic"],
    rules: bodies["today-rules"],
  };
}

/**
 * The prompts as the database has them now, rows over defaults. A draft's bodies stand over
 * both: a change to a day's prompts tried before it is live.
 */
export async function readTodayPrompts(
  db: Db,
  draft: Partial<Record<string, string>> = {},
): Promise<TodayPrompts> {
  const { data, error } = await db
    .from("ai_prompts")
    .select("id, body")
    .in("id", [...TODAY_PROMPT_IDS]);
  if (error) throw new Error(`today's prompts: ${error.message}`);
  const drafted = TODAY_PROMPT_IDS.flatMap((id) => {
    const body = draft[id];
    return body ? [{ id, body }] : [];
  });
  return todayPrompts([...(data ?? []).filter((row) => !draft[row.id]), ...drafted]);
}

/**
 * Which words a day was written with, kept on its row: the version alone while the prompts are
 * the code's, with a short hash of them once a row on the dashboard changes one.
 */
export async function promptVersion(prompts: TodayPrompts): Promise<string> {
  const defaults = todayPrompts();
  if (
    prompts.passage === defaults.passage &&
    prompts.topic === defaults.topic &&
    prompts.rules === defaults.rules
  ) {
    return TODAY_PROMPT_VERSION;
  }
  const hash = await sha256Hex(`${prompts.passage}\n${prompts.topic}\n${prompts.rules}`);
  return `${TODAY_PROMPT_VERSION}.${hash.slice(0, 8)}`;
}

/** Who the site is for and the language every day keeps, ahead of the day's own text. */
export const ABOUT = `WikiSubmission is a site for the Quran in Dr. Rashad Khalifa's authorized English translation and for his work. Its readers are Submitters and people learning about Submission: some know the Quran well, many are still reading it.

Write in plain American English, without dashes of any kind: no hyphen standing for a dash, and a range of verses written "7:11 to 12". Say Submission and Submitters, never Islam or Muslims, unless quoting the text. Call God GOD only inside a quotation of the translation, and God otherwise. Name people, peoples and places as this translation spells them.`;

/**
 * A day's request: what the Daily reading is and the day's text, gathered here; then the prompt
 * for its kind and the rules, as ai_prompts has them; then, for a job an admin asked for, its note.
 */
function dayPrompt(
  book: Book,
  plan: Plan,
  within: string[],
  appendices: number[],
  prompts: TodayPrompts,
  note: string,
): string {
  const passage = passageOf(plan);
  const suras = surasOf(plan.entry);
  const reading = passage
    ? `Today reads one passage, chosen for its subject: ${plan.entry.name}. ${plan.entry.about} The passage is ${
        passage[0]
      } to ${passage[1]}${
        suras.length > 1
          ? `, the suras ${suras.join(", ")} read together`
          : `, from Sura ${suras[0]}, ${book.titles.get(suras[0] as number)}`
      }. Here it is, with its headings and footnotes:

${textOf(book, within)}

Where it sits: ${suras.map((n) => suraOutline(book, n)).join(" ")}`
    : `Today is a topic: ${plan.entry.name}. ${plan.entry.about} Here are verses that bear on it, with their headings and footnotes:

${textOf(book, within)}${appendices
  .map(
    (n) =>
      `\n\nFrom Appendix ${n} of the translation:\n\n${(book.appendices.get(n) ?? "").slice(
        0,
        APPENDIX_CHARS,
      )}`,
  )
  .join("")}`;
  const also = note.trim() ? `\n\nThis time, also: ${note.trim()}` : "";
  return `${ABOUT}

The Daily reading is one day for everyone: a title, a passage or a topic to study, the verse of the day with a reminder sent as a notification after dawn, and a deck of cards the reader goes through, a question on each front and its answer on the back, with deeper cards that lead further into the Quran. Write today's.

${reading}

${(passage ? prompts.passage : prompts.topic).trim()}
${prompts.rules.trim()}${also}`;
}

/**
 * A sura's place for the context: its name, length and section headings with the verse each
 * opens at, so the model can say what came before the passage without the whole sura.
 */
export function suraOutline(book: Book, sura: number): string {
  const rows = book.rows.filter((r) => r.sura === sura);
  const headings = rows.flatMap((r) => {
    const h = book.headings.get(r.key);
    return h ? [`${r.key} ${h}`] : [];
  });
  return `Sura ${sura}, ${book.titles.get(sura) ?? ""}, runs ${rows.length} verses${
    headings.length ? `; its headings: ${headings.join("; ")}.` : "."
  }`;
}

/** A reading elsewhere the study sends a reader on to: one sura's verses, and why. */
export interface Reading {
  from: string;
  to: string;
  why: string;
}

/** A card as the model writes it, and as a deeper card is kept. */
export interface Card {
  front: string;
  back: string;
  verses: string[];
}

/** A day's card: a card and the deeper cards it leads to. */
export interface DayCard extends Card {
  deeper: Card[];
}

/** What the model writes for a day. */
export interface AskedDay {
  theme: string;
  cover_sura: number;
  passage?: { from: string; to: string };
  verse: string;
  heading: string;
  reminder: string;
  study: {
    context: string;
    paragraphs: string[];
    quotes: Array<{ key: string; quote: string; after: number }>;
    further: Reading[];
  };
  cards: DayCard[];
}

const S = { type: "string" } as const;
const strict = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const list = (items: unknown) => ({ type: "array", items });
const card = { front: S, back: S, verses: list(S) };

export function daySchema(kind: DayKind) {
  return strict({
    theme: S,
    cover_sura: { type: "integer" },
    ...(kind === "topic" ? { passage: strict({ from: S, to: S }) } : {}),
    verse: S,
    heading: S,
    reminder: S,
    study: strict({
      context: S,
      paragraphs: list(S),
      quotes: list(strict({ key: S, quote: S, after: { type: "integer" } })),
      further: list(strict({ from: S, to: S, why: S })),
    }),
    cards: list(strict({ ...card, deeper: list(strict(card)) })),
  });
}

// ---------------------------------------------------------------------------------------------
// The checks

/** A day as quran_days keeps it. */
export interface Day {
  date: string;
  kind: DayKind;
  theme: string;
  cover_chapter: number;
  passage_from: string | null;
  passage_to: string | null;
  /**
   * A short piece to read: a paragraph placing the passage, its paragraphs, verses quoted after a
   * paragraph by index, and readings elsewhere to go on to. A study written before the context and
   * the readings has neither.
   */
  study: {
    context?: string;
    paragraphs: string[];
    quotes: Array<{ key: string; text: string; after?: number }>;
    further?: Reading[];
  };
  /** The deck, CARDS[0] to CARDS[1], in the order a reader goes through it. */
  cards: DayCard[];
  verse_id: string;
  heading: string;
  reminder: string;
}

/** What a run keeps of a day: the day, and what was dropped from it and why. */
export interface Line {
  date: string;
  unit: string;
  prompt_version: string;
  day: Day;
  dropped: string[];
}

/** What the house words refuse: exclamation marks, dashes and quotation marks. */
const FORBIDDEN = /[!"“”]/;
/**
 * The greeting card's words, which made the reminders read alike and say little, and the hedges
 * and the wellness and workplace words, which made them read as a memo.
 */
export const STOCK =
  /\b(journey|embrac\w*|cultivat\w*|navigat\w*|ripple|brighter days|inner strength|remember that|move through (the|your) day|harmony|uplift\w*|paving the way|empower\w*|take a moment|you may have|perhaps|consider|try to|allow yourself|reflect(ing)? on|appreciat\w*|mindful\w*|self care|intention\w*)\b/i;
/** The words the translation does not use for the religion and its people. */
export const FOREIGN = /\b(islam|islamic|muslims?)\b/i;
const KEY = /\b\d{1,3}:\d{1,3}\b/g;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
/** Prose the voice never writes: a dash, or the religion named as the translation does not. */
const offVoice = (...xs: string[]) => xs.some((x) => DASH.test(x) || FOREIGN.test(x));

/** Why the day's title, verse, heading or reminder cannot be kept, or null. */
export function wordsProblem(
  a: Pick<AskedDay, "theme" | "verse" | "heading" | "reminder">,
  {
    book,
    within,
    used,
  }: {
    book: Book;
    within: Set<string>;
    used: Set<string>;
  },
): string | null {
  const theme = tidy(a.theme);
  if (theme.length < 3 || theme.length > MAX_THEME) {
    return `the title is ${theme.length} characters; it is 3 to ${MAX_THEME}`;
  }
  const text = book.plain.get(a.verse);
  if (!text || !within.has(a.verse)) {
    return `the verse ${a.verse} is not one of the day's`;
  }
  const length = (t: string) => words(t) >= VERSE_WORDS[0] && words(t) <= VERSE_WORDS[1];
  const least = [...within].some((k) => {
    const t = book.plain.get(k) ?? "";
    return length(t) && whole(t);
  })
    ? VERSE_WORDS[0]
    : SHORTEST_VERSE;
  const n = words(text);
  if (n < least || n > VERSE_WORDS[1]) {
    return `the verse ${a.verse} runs ${n} words; it is ${least} to ${VERSE_WORDS[1]}`;
  }
  if (!whole(text)) return `the verse ${a.verse} is not a whole sentence`;
  if (!book.noted.has(a.verse)) {
    return `the verse ${a.verse} has no note to give as its overview`;
  }
  if (used.has(a.verse)) return `the verse ${a.verse} is another day's`;
  const heading = tidy(a.heading);
  if (heading.length < 3 || heading.length > MAX_HEADING) {
    return `the heading is ${heading.length} characters; it is 3 to ${MAX_HEADING}`;
  }
  if (heading.toLowerCase() === theme.toLowerCase()) {
    return "the heading repeats the title";
  }
  if (heading.endsWith("?")) return "the heading asks a question";
  const reminder = tidy(a.reminder);
  if (reminder.length < REMINDER_LENGTH[0] || reminder.length > REMINDER_LENGTH[1]) {
    return `the reminder is ${reminder.length} characters; it is ${
      REMINDER_LENGTH[0]
    } to ${REMINDER_LENGTH[1]}`;
  }
  if (FORBIDDEN.test(`${theme} ${heading} ${reminder}`) || offVoice(theme, heading, reminder)) {
    return "an exclamation mark, a dash, a quotation mark or a word the translation does not use";
  }
  if (/\b\d{1,3}:\d{1,3}\b|\bsura\b|\bverse \d/i.test(reminder)) {
    return "the reminder names a verse or a sura";
  }
  const stock = `${heading} ${reminder}`.match(STOCK);
  if (stock) return `it says "${stock[0]}", a stock phrase`;
  return null;
}

/** A quote of a verse as it is kept: its own words, the marks around it gone. */
const quoteOf = (s: string) =>
  plainVerse(s)
    .replace(/^["'“‘\s]+|["'”’\s]+$/g, "")
    .trim();

/** A list or a heading in what should be prose: a line opening with a bullet, a number or a #. */
const LISTED = /(^|\n)\s*([-*\u2022]|#+|\d+[.)])\s/;
/** The filler the voice refuses (docs/Rules/voice.md). */
export const FILLER =
  /\b(seamless\w*|robust|leverag\w*|delv(e|es|ing)|empower\w*|unlock your|in today's world|let's dive)\b/i;

/** Why a paragraph of the study is not prose in the house voice, or null. */
function proseProblem(raw: string, book: Book, what: string): string | null {
  const p = tidy(raw);
  const [shortest, longest] = PARAGRAPH_LENGTH;
  if (p.length < shortest || p.length > longest) {
    return `${what} is ${p.length} characters; it is ${shortest} to ${longest}`;
  }
  if (LISTED.test(raw.trim()) || /\n\s*\n/.test(raw.trim())) {
    return "the study holds a list or a heading";
  }
  if (p.includes("!") || offVoice(p)) {
    return "the study holds an exclamation mark, a dash or a word the translation does not use";
  }
  const filler = p.match(FILLER);
  if (filler) return `the study says "${filler[0]}", filler`;
  const missing = (p.match(KEY) ?? []).find((k) => !book.plain.has(k));
  if (missing) return `the study names ${missing}, which is not a verse`;
  return null;
}

/**
 * The day's study, a short piece to read: its context and paragraphs prose in the house voice,
 * each verse key they name a verse that exists, or it fails; its quotes word for word in the day's
 * verses, each set after a paragraph that exists, or dropped. Its readings are the day's to check
 * (`readingsFrom`), since they are held to its passage.
 */
export function studyFrom(
  s: Pick<AskedDay["study"], "context" | "paragraphs" | "quotes">,
  { book, within }: { book: Book; within: Set<string> },
): { study: Day["study"] | null; dropped: string[]; problem: string | null } {
  const dropped: string[] = [];
  const fail = (problem: string) => ({ study: null, dropped, problem });
  const [fewest, most] = STUDY_PARAGRAPHS;
  const context = proseProblem(s.context, book, "the context");
  if (context) return fail(context);
  if (s.paragraphs.length < fewest || s.paragraphs.length > most) {
    return fail(`the study runs ${s.paragraphs.length} paragraphs; it is ${fewest} to ${most}`);
  }
  const paragraphs: string[] = [];
  for (const raw of s.paragraphs) {
    const problem = proseProblem(raw, book, "a paragraph of the study");
    if (problem) return fail(problem);
    paragraphs.push(tidy(raw));
  }
  const quotes: Day["study"]["quotes"] = [];
  for (const q of s.quotes) {
    const text = book.plain.get(q.key);
    const quote = quoteOf(q.quote);
    const ok =
      text &&
      within.has(q.key) &&
      words(quote) >= 4 &&
      quote.length <= 600 &&
      text.includes(quote) &&
      !quotes.some((x) => x.key === q.key);
    if (!ok) {
      dropped.push(
        `study quote ${q.key} "${q.quote.slice(0, 40)}": not word for word in the day's verse`,
      );
      continue;
    }
    if (quotes.length >= STUDY_QUOTES) {
      dropped.push(`study quote ${q.key}: past the ${STUDY_QUOTES} a study quotes`);
      continue;
    }
    const placed = Number.isInteger(q.after) && q.after >= 0 && q.after < paragraphs.length;
    if (!placed) {
      dropped.push(`study quote ${q.key}: after paragraph ${q.after}, none; set at the end`);
    }
    quotes.push(placed ? { key: q.key, text: quote, after: q.after } : { key: q.key, text: quote });
  }
  return {
    study: { context: tidy(s.context), paragraphs, quotes },
    dropped,
    problem: null,
  };
}

/**
 * The readings a study sends a reader on to, each kept only where it is real and of use: verses
 * that exist, in order, in one sura, at most `LONGEST_PASSAGE`, none of them the day's own passage or
 * another reading's, with a short line on why in the house voice. One that fails is dropped and
 * said so, never the day.
 */
export function readingsFrom(
  asked: Reading[],
  { book, own }: { book: Book; own: [string, string] | null },
): { further: Reading[]; dropped: string[] } {
  const further: Reading[] = [];
  const dropped: string[] = [];
  const taken = new Set(own ? keysBetween(book, own[0], own[1]) : []);
  const [shortest, longest] = WHY_LENGTH;
  for (const r of asked) {
    const at = `reading ${r.from} to ${r.to}`;
    const a = book.at.get(r.from);
    const b = book.at.get(r.to);
    const rowA = a === undefined ? undefined : book.rows[a];
    const rowB = b === undefined ? undefined : book.rows[b];
    const why = tidy(r.why);
    const problem =
      !rowA || !rowB
        ? "not a verse"
        : rowA.sura !== rowB.sura
          ? "runs across suras"
          : rowB.verse < rowA.verse
            ? "runs backward"
            : rowB.verse - rowA.verse + 1 > LONGEST_PASSAGE
              ? `runs ${rowB.verse - rowA.verse + 1} verses; at most ${LONGEST_PASSAGE}`
              : keysBetween(book, r.from, r.to).some((k) => taken.has(k))
                ? "the day's own passage, or another reading's"
                : why.length < shortest || why.length > longest
                  ? `its line is ${why.length} characters; it is ${shortest} to ${longest}`
                  : FORBIDDEN.test(why) || offVoice(why) || FILLER.test(why) || STOCK.test(why)
                    ? "its line is not in the house voice"
                    : (why.match(KEY) ?? []).some((k) => !book.plain.has(k))
                      ? "its line names a verse that is not one"
                      : further.length >= FURTHER
                        ? `past the ${FURTHER} a study offers`
                        : null;
    if (problem) {
      dropped.push(`${at}: ${problem}`);
      continue;
    }
    for (const k of keysBetween(book, r.from, r.to)) taken.add(k);
    further.push({ from: r.from, to: r.to, why });
  }
  return { further, dropped };
}

/** A card's words as compared for a repeat: folded, without punctuation, single spaced. */
const plainWords = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Whether a back only says its front again: it adds no word of four letters or more that the
 * front lacks ("Yes, Joseph saw it." to "Did Joseph see it?").
 */
export function restates(front: string, back: string): boolean {
  const asked = new Set(plainWords(front).split(" "));
  return !plainWords(back)
    .split(" ")
    .some((w) => w.length >= 4 && !asked.has(w));
}

/**
 * Why a card cannot be kept, or null: a front or back too short or too long; one to three verses
 * that exist, each allowed where the card stands (`allowed`: a top card's are the day's); prose in
 * the house voice outside what it quotes (no exclamation mark, dash, filler or word the
 * translation does not use, and every verse key it names a verse); each quotation word for word
 * in one of its verses; a back that says more than its front; a front no other card asks.
 */
export function cardProblem(
  c: Card,
  {
    book,
    allowed,
    fronts,
  }: {
    book: Book;
    allowed: (key: string) => boolean;
    fronts: Set<string>;
  },
): string | null {
  const front = tidy(c.front);
  const back = tidy(c.back);
  if (front.length < FRONT_LENGTH[0] || front.length > FRONT_LENGTH[1]) {
    return `the front is ${front.length} characters; it is ${
      FRONT_LENGTH[0]
    } to ${FRONT_LENGTH[1]}`;
  }
  if (back.length < BACK_LENGTH[0] || back.length > BACK_LENGTH[1]) {
    return `the back is ${back.length} characters; it is ${BACK_LENGTH[0]} to ${BACK_LENGTH[1]}`;
  }
  const verses = [...new Set(c.verses.map((k) => k.trim()))];
  if (verses.length < CARD_VERSES[0] || verses.length > CARD_VERSES[1]) {
    return `it names ${verses.length} verses; a card rests on ${
      CARD_VERSES[0]
    } to ${CARD_VERSES[1]}`;
  }
  const missing = verses.find((k) => !book.plain.has(k));
  if (missing) return `it rests on ${missing}, which is not a verse`;
  const outside = verses.find((k) => !allowed(k));
  if (outside) {
    return `it rests on ${outside}, which is not one of the day's verses`;
  }
  const own = outsideQuotations(`${front} ${back}`);
  if (own.includes("!") || DASH.test(`${front} ${back}`) || FOREIGN.test(own)) {
    return "an exclamation mark, a dash or a word the translation does not use";
  }
  const filler = own.match(FILLER);
  if (filler) return `it says "${filler[0]}", filler`;
  const named = (own.match(KEY) ?? []).find((k) => !book.plain.has(k));
  if (named) return `it names ${named}, which is not a verse`;
  const loose = [...quotationsIn(front), ...quotationsIn(back)].find(
    (q) => !verses.some((k) => standsIn(book.plain.get(k) ?? "", q)),
  );
  if (loose !== undefined) {
    return `it quotes "${loose.slice(0, 40)}", which is not word for word in its verses`;
  }
  if (restates(front, back)) return "the back says the front again";
  if (fronts.has(plainWords(front))) return "another card asks the same";
  return null;
}

/**
 * The deck from the model's cards, each checked (`cardProblem`): the top cards first, against the
 * day's own verses, at most CARDS[1] of them; then each kept card's deeper cards, against the
 * whole Quran, at most DEEPER a card, so a deeper card that asks what a top card asks gives way to
 * it. A card that fails is dropped with its deeper cards, a deeper card alone, and both said so.
 */
export function cardsFrom(
  asked: DayCard[],
  { book, within }: { book: Book; within: Set<string> },
): { cards: DayCard[]; dropped: string[] } {
  const dropped: string[] = [];
  const fronts = new Set<string>();
  const at = (c: Card) => `"${tidy(c.front).slice(0, 50)}"`;
  const keep = (c: Card): Card => {
    fronts.add(plainWords(tidy(c.front)));
    return {
      front: tidy(c.front),
      back: tidy(c.back),
      verses: [...new Set(c.verses.map((k) => k.trim()))],
    };
  };
  const tops: Array<{ card: Card; asked: Card[] }> = [];
  for (const c of asked) {
    const problem =
      cardProblem(c, {
        book,
        allowed: (k) => within.has(k),
        fronts,
      }) ?? (tops.length >= CARDS[1] ? `past the ${CARDS[1]} a day holds` : null);
    if (problem) dropped.push(`card ${at(c)}: ${problem}`);
    else tops.push({ card: keep(c), asked: c.deeper ?? [] });
  }
  const cards = tops.map(({ card, asked: more }) => {
    const deeper: Card[] = [];
    for (const d of more) {
      const problem =
        deeper.length >= DEEPER
          ? `past the ${DEEPER} a card leads to`
          : cardProblem(d, { book, allowed: () => true, fronts });
      if (problem) dropped.push(`deeper card ${at(d)}: ${problem}`);
      else deeper.push(keep(d));
    }
    return { ...card, deeper };
  });
  return { cards, dropped };
}

/**
 * The model's day made a day, every part checked against the text: the title, verse, heading and
 * reminder, the study, its readings and the cards. A day whose words or study fail, or with fewer
 * than CARDS[0] cards left, is no day, and says why; what was dropped along the way is said either
 * way.
 */
export function dayFrom(
  asked: AskedDay,
  {
    book,
    context,
    used = new Set(),
  }: {
    book: Book;
    context: Context;
    used?: Set<string>;
  },
): { day: Day | null; dropped: string[]; problem: string | null } {
  const { plan } = context;
  const within = new Set(context.within);
  const problem = wordsProblem(asked, { book, within, used });
  if (problem) return { day: null, dropped: [], problem };
  const study = studyFrom(asked.study, { book, within });
  if (!study.study) {
    return { day: null, dropped: study.dropped, problem: study.problem };
  }
  const dropped = [...study.dropped];

  let passage = passageOf(plan);
  if (plan.kind === "topic" && asked.passage) {
    const keys = keysBetween(book, asked.passage.from, asked.passage.to);
    const one = new Set(keys.map((k) => k.split(":")[0])).size === 1;
    if (
      keys.length >= 4 &&
      keys.length <= LONGEST_PASSAGE &&
      one &&
      within.has(asked.passage.from)
    ) {
      passage = [asked.passage.from, asked.passage.to];
    } else {
      dropped.push(
        `passage ${asked.passage.from} to ${asked.passage.to}: not 4 to ${LONGEST_PASSAGE} verses of one sura among those shown`,
      );
    }
  }
  const suras =
    plan.kind === "passage" ? surasOf(plan.entry) : [...new Set([...within].map(suraOf))];
  const cover = suras.includes(asked.cover_sura)
    ? asked.cover_sura
    : plan.kind === "passage"
      ? (suras[0] as number)
      : passage
        ? suraOf(passage[0])
        : suraOf(asked.verse);
  if (cover !== asked.cover_sura) {
    dropped.push(`cover ${asked.cover_sura}: not one of the day's suras; ${cover} instead`);
  }

  const readings = readingsFrom(asked.study.further, { book, own: passage });
  dropped.push(...readings.dropped);

  const deck = cardsFrom(asked.cards, { book, within });
  dropped.push(...deck.dropped);
  if (deck.cards.length < CARDS[0]) {
    return {
      day: null,
      dropped,
      problem: `only ${deck.cards.length} cards passed the checks; a day holds ${
        CARDS[0]
      } to ${CARDS[1]}`,
    };
  }

  return {
    day: {
      date: plan.date,
      kind: plan.kind,
      theme: tidy(asked.theme),
      cover_chapter: cover,
      passage_from: passage?.[0] ?? null,
      passage_to: passage?.[1] ?? null,
      study: readings.further.length ? { ...study.study, further: readings.further } : study.study,
      cards: deck.cards,
      verse_id: asked.verse,
      heading: tidy(asked.heading),
      reminder: tidy(asked.reminder),
    },
    dropped,
    problem: null,
  };
}

// ---------------------------------------------------------------------------------------------
// The SQL

/** A day as the SQL file upserts it, a day a developer edited left alone. */
export function dayStatement(line: Line, model: string): string {
  const d = line.day;
  const opt = (s: string | null) => (s === null ? "null" : lit(s));
  const columns = [
    "kind",
    "theme",
    "cover_chapter",
    "passage_from",
    "passage_to",
    "study",
    "cards",
    "verse_id",
    "heading",
    "reminder",
    "model",
    "prompt_version",
  ];
  return `insert into public.quran_days (date, ${columns.join(", ")}) values (${lit(
    d.date,
  )}, ${lit(d.kind)}, ${lit(d.theme)}, ${d.cover_chapter}, ${opt(
    d.passage_from,
  )}, ${opt(d.passage_to)}, ${jsonLit(d.study)}, ${jsonLit(d.cards)}, ${lit(
    d.verse_id,
  )}, ${lit(d.heading)}, ${lit(d.reminder)}, ${lit(model)}, ${lit(
    line.prompt_version,
  )}) on conflict (date) do update set ${columns
    .map((c) => `${c} = excluded.${c}`)
    .join(", ")}, written_at = now() where quran_days.edited_at is null and (${columns
    .map((c) => `quran_days.${c}`)
    .join(", ")}) is distinct from (${columns.map((c) => `excluded.${c}`).join(", ")});`;
}

/** The newest line of each date, in date order. */
export function latest(lines: Line[]): Line[] {
  const by = new Map<string, Line>();
  for (const l of lines) by.set(l.date, l);
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------------------------
// The run

/** The most tokens a day's answer may run to, thinking included. */
export const MAX_TOKENS = 16_000;
/** More than the longest day's request reads (a topic with its appendices, about 37k), with room. */
export const MOST_PROMPT_TOKENS = 50_000;
/** About how many characters of the request make a token, for the plan and the bound. */
const CHARS_PER_TOKEN = 3.5;
/** The tokens one day is assumed to write, thinking included, until a trial measures it. */
const OUT_TOKENS = 8000;
const [PRICE_IN, PRICE_OUT] = priceOf(WRITER);
/**
 * The most one day may cost at the writer's list price, a full answer to the longest request: what
 * the ai service reserves of the writer's daily dollars when it claims a day.
 */
export const DAY_BOUND = (MOST_PROMPT_TOKENS * PRICE_IN + MAX_TOKENS * PRICE_OUT) / 1e6;
const promptTokens = (prompt: string) => prompt.length / CHARS_PER_TOKEN;
/** The plan's estimate of a day, not a bill. */
const estimate = (prompt: string) =>
  promptTokens(prompt) * (PRICE_IN / 1e6) + OUT_TOKENS * (PRICE_OUT / 1e6);

/** The dates from `from`, `days` of them. */
export const datesFrom = (from: string, days: number) =>
  Array.from({ length: days }, (_, i) => addDays(from, i));

const describe = (book: Book, p: Plan) => {
  const passage = passageOf(p);
  return passage
    ? `${p.entry.name}  ${passage[0]} to ${passage[1]}  ${surasOf(p.entry)
        .map((s) => `${s} ${book.titles.get(s) ?? ""}`)
        .join(", ")}`
    : p.entry.name;
};

/** The deeper cards of a deck, counted. */
export const deeperIn = (cards: DayCard[]) => cards.reduce((n, c) => n + c.deeper.length, 0);

/**
 * Writes one day: its request asked once, the answer held to the checks. A day that fails them is
 * no line, with the reason, and a request longer than DAY_BOUND allows is never sent; what was
 * dropped is said either way. The CLI and the ai service's writer both write a day through here.
 */
export async function writeDay(
  book: Book,
  plan: Plan,
  {
    used,
    prompts = todayPrompts(),
    version = TODAY_PROMPT_VERSION,
    note = "",
    tally,
  }: {
    used: Set<string>;
    prompts?: TodayPrompts;
    version?: string;
    note?: string;
    tally: Tally;
  },
): Promise<{ line: Line | null; problem: string | null; dropped: string[] }> {
  const context = contextOf(book, plan, { prompts, note });
  const tokens = Math.round(promptTokens(context.prompt));
  if (tokens > MOST_PROMPT_TOKENS) {
    return {
      line: null,
      problem: `the request runs to about ${tokens} tokens, past the ${MOST_PROMPT_TOKENS} a day is reserved for`,
      dropped: [],
    };
  }
  const answer = await ask(
    {
      model: WRITER,
      max_tokens: MAX_TOKENS,
      thinking: { type: "adaptive" },
      output_config: {
        effort: "medium",
        format: { type: "json_schema", schema: daySchema(plan.kind) },
      },
      messages: [{ role: "user", content: context.prompt }],
    },
    tally,
  );
  const made = dayFrom(readJson<AskedDay>(answer.text), {
    book,
    context,
    used,
  });
  if (!made.day) {
    return { line: null, problem: made.problem, dropped: made.dropped };
  }
  return {
    line: {
      date: plan.date,
      unit: plan.unit,
      prompt_version: version,
      day: made.day,
      dropped: made.dropped,
    },
    problem: null,
    dropped: made.dropped,
  };
}

/**
 * Writes a day straight to the database with its cards (write_quran_day). A day a person edited is
 * kept unless `force`, which writes over it and clears the edit. With `job`, the database refuses
 * the day unless that writer job still holds its claim on the date, so a job failed as left running
 * never writes over a newer job's day. Answers whether it was written or kept.
 */
export async function saveDay(
  db: Db,
  line: Line,
  { model = WRITER, force = false, job }: { model?: string; force?: boolean; job?: string } = {},
): Promise<"written" | "kept"> {
  const { data, error } = await db.rpc("write_quran_day", {
    p_day: json(line.day),
    p_model: model,
    p_prompt_version: line.prompt_version,
    p_force: force,
    ...(job ? { p_job: job } : {}),
  });
  if (error) {
    throw new Error(`the day ${line.date} was not saved: ${error.message}`);
  }
  return data === "kept" ? "kept" : "written";
}

/**
 * `plan` prints the schedule for the range, each day's request size and an estimate, and asks
 * nothing. `trial` writes one date, printed and not kept. Otherwise each date of the range not
 * yet written (for the same passage or topic) is written, and today.sql holds every day written.
 * `sql` writes the file from what is written, asking nothing.
 */
export async function writeToday(
  db: Db,
  {
    plan: planOnly = false,
    trial,
    from = new Date().toISOString().slice(0, 10),
    days = 30,
    sql: sqlOnly = false,
    tally = new Tally(),
    draft = false,
  }: {
    /** A trial or a plan alone: under the draft in .written/eval/prompts-draft.json. */
    draft?: boolean;
    plan?: boolean;
    trial?: string;
    from?: string;
    days?: number;
    sql?: boolean;
    tally?: Tally;
  } = {},
) {
  const dir = await folder("today");
  const file = new URL("days.jsonl", dir);
  const written = await readLines<Line>(file);
  const book = await readBook(db);
  const dates = trial ? [trial] : datesFrom(from < TODAY_START ? TODAY_START : from, days);
  const plans = dates.map((d) => planOf(d));
  const drafted = draft ? await readDraft() : {};
  const prompts = await readTodayPrompts(db, drafted);
  if (draft)
    console.log(
      `Under a draft of ${Object.keys(drafted).sort().join(", ")}: not what production runs.`,
    );

  if (planOnly) {
    console.log(
      `the list: ${SCHEDULE.length} days (${PASSAGES.length} passages, ${WORSHIP_TOPICS.length} topics of worship, ${SUBJECT_TOPICS.length} other topics), then it starts over`,
    );
    let total = 0;
    for (const p of plans) {
      const c = contextOf(book, p, { prompts });
      const cost = estimate(c.prompt);
      total += cost;
      const tokens = promptTokens(c.prompt);
      console.log(
        `${p.date} ${p.kind.padEnd(7)} ${describe(
          book,
          p,
        )}  (${c.within.length} verses read, about ${Math.round(tokens / 1000)}k tokens in${
          tokens > MOST_PROMPT_TOKENS ? ", past the bound" : ""
        }, $${cost.toFixed(2)})`,
      );
    }
    console.log(
      `about $${total.toFixed(2)} for ${plans.length} days at ${
        OUT_TOKENS / 1000
      }k tokens out a day; a trial measures it. A job reserves $${DAY_BOUND.toFixed(2)}.`,
    );
    return;
  }

  const version = await promptVersion(prompts);
  const write = (p: Plan) =>
    writeDay(book, p, {
      used: new Set(
        latest(written)
          .filter((l) => l.date !== p.date)
          .map((l) => l.day.verse_id),
      ),
      prompts,
      version,
      tally,
    });

  if (trial) {
    const p = plans[0] as Plan;
    console.log(`${p.date}: ${p.kind} ${describe(book, p)}`);
    const made = await write(p);
    if (made.line) {
      const { cards, ...day } = made.line.day;
      console.log(JSON.stringify(day, null, 2));
      for (const c of cards) {
        console.log(`\n${c.front}\n  ${c.back} (${c.verses.join(", ")})`);
        for (const d of c.deeper) {
          console.log(`  deeper: ${d.front}\n    ${d.back} (${d.verses.join(", ")})`);
        }
      }
    } else console.log(`not written: ${made.problem}`);
    for (const d of made.dropped) console.log(`dropped: ${d}`);
    console.log(`spent ${tally}`);
    return;
  }

  const done = new Set(written.map((l) => `${l.date} ${l.unit}`));
  const todo = sqlOnly ? [] : plans.filter((p) => !done.has(`${p.date} ${p.unit}`));
  const unwritten: string[] = [];
  if (todo.length) console.log(`${todo.length} days to write`);
  const failed = await pool(
    todo,
    WIDTH,
    async (p) => {
      const made = await write(p);
      if (!made.line) {
        unwritten.push(`${p.date}: ${made.problem}`);
        return;
      }
      written.push(made.line);
      await appendLine(file, made.line);
      const { cards } = made.line.day;
      console.log(
        `${p.date} ${made.line.day.theme}: ${cards.length} cards, ${deeperIn(cards)} deeper${
          made.dropped.length ? `; dropped ${made.dropped.join("; ")}` : ""
        }`,
      );
    },
    (p) => p.date,
    tally,
  );

  const lines = latest(written);
  const sql = new URL("today.sql", dir);
  await writeSql(
    sql,
    `${lines.length} days of the Daily reading, ${lines[0]?.date ?? ""} to ${
      lines.at(-1)?.date ?? ""
    }, by ${WRITER}.`,
    lines.map((l) => dayStatement(l, WRITER)),
  );
  console.log(
    `written: ${lines.length} days in all; ${sql.pathname}; spent this run ${tally}${
      unwritten.length ? `\nnot written, asked again next run:\n${unwritten.join("\n")}` : ""
    }${failed.length ? `\nfailed: ${failed.join(", ")}` : ""}`,
  );
}
