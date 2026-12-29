import { CONTACT_PRAYER_RECORDING } from "../../_shared/contract/practices.ts";
import { warn } from "../../_shared/log.ts";
import { serviceDb } from "./db.ts";
import type { LibraryPassage, SearchOptions } from "./search.ts";
import { seconds } from "./text.ts";

const prayer = /\b(?:prayers?|salat|salah|pray|praying)\b/i;

/** Only a request for the procedure should displace ordinary search results. */
function asksHowToPray(text: string): boolean {
  if (/\bnamaz(?:ı)? nasıl kıl(?:ınır|arım|abilirim)/.test(text)) return true;
  if (!prayer.test(text) || /\b(?:why|how many|what time)\b|^(?:when|where)\b/.test(text))
    return false;
  if (/\b(?:missed|travel\w*|shorten|make up|friday|funeral|ablution)\b/.test(text)) return false;
  if (
    /\b(?:step[- ]by[- ]step|steps (?:of|for|in|to)|walk me through|what (?:do|should) (?:i|we) (?:say|recite))\b/.test(
      text,
    )
  )
    return true;
  const request =
    /(?:^how to |\b(?:show me how to|teach me(?: how to| to)?|explain how to|learn how to|how (?:do|can|should) (?:i|we|you)) )(.+)/.exec(
      text,
    );
  return (
    !!request &&
    /^(?:properly )?(?:pray\b|(?:(?:perform|observe|do|offer|say) )?(?:(?:a|the|my|five|daily|contact|dawn|noon|afternoon|sunset|night) )*(?:prayers?|salat|salah)\b)/.test(
      request[1],
    )
  );
}

const references = {
  prayer: ["5:6", "2:144"],
  ablution: ["5:6", "4:43"],
  missed: ["4:103"],
  friday: ["62:9", "62:10"],
  fasting: ["2:183", "2:184", "2:185", "2:187"],
  zakat: ["6:141", "2:215"],
  hajj: ["3:97", "2:196", "2:197", "2:158", "2:198", "2:203", "22:29"],
};
type Practice = keyof typeof references;

function asksAboutFasting(text: string) {
  if (/\b(?:fasting|fasts|sawm|suhoor|iftar)\b/.test(text)) return true;
  if (
    /\bramadan\b/.test(text) &&
    /\b(?:fast|eat|drink|travel|sick|exempt|missed|make up|observe)\w*\b/.test(text)
  )
    return true;
  // "How fast" and "a fast car" describe speed.
  if (/\bhow fast\b/.test(text)) return false;
  return (
    /\b(?:i|we|you|to|must|should|can) fast\b|\bfast (?:during|for|from|until|while|on)\b/.test(
      text,
    ) ||
    /\b(?:the|a|my|our) fast(?:$|[?.,!]| (?:during|in|if|when|while|on|for|start|end|begin|valid|today|tomorrow)\b)/.test(
      text,
    )
  );
}

function subjects(text: string): Practice[] {
  const found: Practice[] = [];
  const washing =
    /\bwash(?:ing)? (?:up )?(?:before|for) (?:the )?(?:contact )?(?:prayer|salat|salah|praying)\b/;
  if (/\b(?:ablutions?|wudh?u|wudoo|tayammum|ghusl)\b/.test(text) || washing.test(text))
    found.push("ablution");
  const friday =
    /\bjum(?:u|m)?[' ]?a+h?\b/.test(text) ||
    (/\bfridays?\b/.test(text) &&
      (prayer.test(text) || /\b(?:congregation|sermon|mosque|masjid)\b/.test(text)));
  const missed =
    /\b(?:miss(?:ed|ing)?|overslept|slept through|make[ -]up|makeup prayers?|made up|(?:forget|forgot) (?:to pray|(?:my |the )?(?:contact )?prayers?)|too late)\b/;
  // Missing a unit in congregation and missing an entire prayer are different questions.
  const partial = /\b(?:miss(?:ed|ing)?|make up) (?:\w+ ){0,3}(?:units?|rak[' ]?a\w*)\b/;
  const named = /\b(?:fajr|dhuhr|asr|maghrib|isha)\b/;
  if (missed.test(text) && (prayer.test(text) || friday || named.test(text)) && !partial.test(text))
    found.push("missed");
  if (friday) found.push("friday");
  if (asksAboutFasting(text)) found.push("fasting");
  if (/\b(?:zaka+[th]|obligatory charity|obligatory alms)\b/.test(text)) found.push("zakat");
  const rites = /\b(?:hajj?|ihra+m|tawa+f|safa and marwah?|muzdalifah?)\b/;
  const pilgrimage =
    /\b(?:perform|make|observe|steps of|rites of) (?:the |a )?pilgrimage\b(?! to )|\bpilgrimage to (?:mecca|makkah|the ka['‘]?ba)\b/;
  if (rites.test(text) || pilgrimage.test(text)) found.push("hajj");
  if (!found.length && asksHowToPray(text)) found.push("prayer");
  return found;
}

/** Only a short continuation without a subject inherits the previous question's practice. */
export function practicesFor(question: string, before = ""): Practice[] {
  const clean = (s: string) => s.toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").trim();
  const text = clean(question);
  if (!before) return subjects(text);
  const follow = text.replace(/^and /, "").replace(/[?.!]+$/, "");
  const steps = /^(?:what are the steps|step by step|how do i do (?:it|that))$/.test(follow);
  const makeup = /^can i make it up(?: later)?$/.test(follow);
  const exception =
    /^(?:what about (?:women|travelers|travell?ing|children)|what if (?:i am|i'm) (?:sick|travell?ing))$/.test(
      follow,
    );
  const giving =
    /^(?:how much(?: do i (?:give|pay))?|who (?:gets|receives) it|when is it due|what percentage|gross or net)$/.test(
      follow,
    );
  const pilgrimage =
    /^(?:which months|when can i go|how many times|what if i can't afford it)$/.test(follow);
  if (!steps && !makeup && !exception && !giving && !pilgrimage) return subjects(text);
  const prior = clean(before);
  const topics = subjects(prior);
  if (giving) return topics.includes("zakat") ? ["zakat"] : [];
  if (pilgrimage) return topics.includes("hajj") ? ["hajj"] : [];
  if (makeup && !topics.includes("fasting") && (prayer.test(prior) || topics.includes("friday")))
    return topics.includes("friday") ? ["missed", "friday"] : ["missed"];
  if (topics.length) return topics;
  return steps && prayer.test(prior) ? ["prayer"] : [];
}

type Scope = Pick<SearchOptions, "sources" | "sections" | "signal">;
type Source = "quran" | "appendices" | "recordings";

/** Read existing passage IDs, under the public branch of search_ai_library's admission rules. */
async function read(
  source: Source,
  keys: string[],
  { sources, sections, signal }: Scope,
): Promise<LibraryPassage[]> {
  if (sources?.length && !sources.includes(source)) return [];
  const query = serviceDb()
    .from("ai_documents")
    .select(
      "key,title,url,meta,ai_sources!inner(kind),library_works!inner(id,slug,ai_preface,library_shelves!inner(slug,ai_enabled,parent:parent_id(slug,ai_enabled))),ai_passages(id,position,locator,body,meta)",
    )
    .eq("source_id", source)
    .eq("enabled", true)
    .neq("content_hash", "")
    .eq("ai_sources.enabled", true)
    .eq("library_works.status", "published")
    .eq("library_works.access", "public")
    .eq("library_works.ai_allowed", true)
    .order("position", { referencedTable: "ai_passages" });
  if (source === "quran")
    query
      .in("key", [...new Set(keys.map((key) => `sura-${key.split(":")[0]}`))])
      .in("ai_passages.locator", keys);
  else if (source === "appendices") query.eq("meta->>number", "15");
  else query.eq("library_works.slug", CONTACT_PRAYER_RECORDING.slug);
  if (signal) query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const passages: LibraryPassage[] = [];
  for (const doc of data) {
    const work = doc.library_works;
    const shelf = work.library_shelves;
    if (!shelf.ai_enabled || shelf.parent?.ai_enabled === false) continue;
    const section = shelf.parent?.slug ?? shelf.slug;
    if (sections?.length && !sections.includes(section)) continue;
    for (const p of doc.ai_passages) {
      const meta = p.meta as Record<string, unknown>;
      // The rate is in the note to 6:141. Keep its own passage ID and note marker.
      if (meta.footnote && !(source === "quran" && p.locator === "6:141")) continue;
      if (!p.body.trim()) continue;
      passages.push({
        id: p.id,
        source,
        kind: doc.ai_sources.kind,
        public: true,
        documentKey: doc.key,
        title: doc.title,
        url: doc.url,
        documentMeta: {
          ...(doc.meta as Record<string, unknown>),
          library_work: work.id,
          slug: work.slug,
        },
        locator: p.locator,
        body: p.body,
        meta,
        score: 1,
        section,
        ...(work.ai_preface ? { preface: work.ai_preface } : {}),
      });
    }
  }
  return passages;
}

function hasClip(topic: Practice): topic is "prayer" | "ablution" | "missed" | "friday" {
  return topic === "prayer" || topic === "ablution" || topic === "missed" || topic === "friday";
}

/** A transcript window can begin before the clip. Never bridge a gap in a partial transcript. */
function demonstration(rows: LibraryPassage[], topics: Practice[]) {
  const windows = rows.map((p) => ({
    p,
    at: typeof p.meta.start === "number" ? p.meta.start : seconds(p.locator),
  }));
  const selected = new Set<LibraryPassage>();
  const clips = CONTACT_PRAYER_RECORDING.clips;
  const startOf = (from: number) =>
    windows.findLast(({ at }) => at !== null && at <= from && at >= from - 90);
  for (const topic of topics) {
    if (!hasClip(topic)) continue;
    // Sample one window per movement for a whole demonstration. A question on a
    // single step has room for the rest of its clip as well.
    if (topic === "prayer") {
      for (const clip of [
        clips.opening,
        clips.bow,
        clips.prostrate,
        clips.close,
        clips.sit,
        clips.key,
        clips.stand,
        clips.intention,
      ]) {
        const hit =
          startOf(clip.from) ??
          windows.find(({ at }) => at !== null && at >= clip.from && at < clip.to);
        if (hit) selected.add(hit.p);
      }
    } else {
      const clip = clips[topic];
      const first = startOf(clip.from);
      if (first) selected.add(first.p);
      for (const { at, p } of windows) {
        if (at !== null && at > clip.from && at < clip.to) selected.add(p);
      }
    }
  }
  return [...selected].slice(0, 6);
}

export async function practiceEvidence(
  question: string,
  before: string,
  scope: Scope,
): Promise<LibraryPassage[]> {
  const topics = practicesFor(question, before);
  if (!topics.length) return [];
  const keys = [...new Set(topics.flatMap((topic) => references[topic]))];
  const load = (source: Source) =>
    read(source, keys, scope).catch((error) => {
      if (scope.signal?.aborted) throw error;
      warn("practice evidence", error);
      return [];
    });
  const [verses, appendix, recording] = await Promise.all([
    load("quran"),
    topics.some((t) => t !== "ablution" && t !== "fasting") ? load("appendices") : [],
    topics.some(hasClip) ? load("recordings") : [],
  ]);
  const selected = new Set<LibraryPassage>();
  // Adjacent windows overlap. Prefer the one about the practice over a passing mention
  // at the end of the previous section.
  if (topics.includes("zakat")) {
    const giving = appendix.filter(
      (p) =>
        /\bzakat\b/i.test(p.body) &&
        /\bincome\b/i.test(p.body) &&
        /2\.5\s*(?:%|percent)/i.test(p.body),
    );
    giving.sort((a, b) => a.body.search(/\bzakat\b/i) - b.body.search(/\bzakat\b/i));
    const rate = giving.find((p) => /\b(?:parents|relatives|orphans)\b/i.test(p.body)) ?? giving[0];
    if (rate) selected.add(rate);
  }
  if (topics.includes("hajj")) {
    const start = appendix.find(
      (p) =>
        /\bhajj\b/i.test(p.body) &&
        /\b(?:sacred months|lifetime)\b/i.test(p.body) &&
        /\b(?:ihra+m|marwah?|ka['‘’]?ba)\b/i.test(p.body),
    );
    const rites = appendix.find(
      (p) =>
        /\b(?:arafa+t|muzdalifah?)\b/i.test(p.body) && /\b(?:mina|stoning|marwah?)\b/i.test(p.body),
    );
    if (start) selected.add(start);
    if (rites) selected.add(rites);
  }
  if (topics.includes("missed")) {
    const missed = appendix.find(
      (p) =>
        /\bmissed\b/i.test(p.body) &&
        /\b(?:prayers?|salat)\b/i.test(p.body) &&
        /\b(?:made up|make up|repent\w*)\b/i.test(p.body),
    );
    if (missed) selected.add(missed);
  }
  if (topics.includes("friday")) {
    const friday = appendix.find(
      (p) =>
        /\bfriday\b/i.test(p.body) && /\b(?:congregational|obligatory|woman|women)\b/i.test(p.body),
    );
    if (friday) selected.add(friday);
  }
  if (topics.includes("prayer")) {
    const units = appendix.find(
      (p) =>
        /\bunits?\b/i.test(p.body) &&
        /\b(?:dawn|sunset|noon|bowings?|prostrations?)\b/i.test(p.body),
    );
    const key = appendix.find(
      (p) => /\bthe key\b/i.test(p.body) && /\b(?:recit\w*|arabic)\b/i.test(p.body),
    );
    const movements = appendix.find(
      (p) => /\bbowings?\b/i.test(p.body) && /\bprostrations?\b/i.test(p.body),
    );
    for (const p of appendix.filter((p) => p === units || p === key || p === movements).slice(0, 2))
      selected.add(p);
  }
  // For a combined question, give each practice its first reference and keep the
  // supporting passages ahead of the remaining verses in the Fast budget.
  const first = new Set(topics.map((topic) => references[topic][0]));
  const ordered = keys.flatMap((key) =>
    verses
      .filter((p) => p.locator === key)
      .sort((a, b) => Number(!!a.meta.footnote) - Number(!!b.meta.footnote)),
  );
  const primary = (p: LibraryPassage) => topics.length === 1 || first.has(p.locator);
  return [
    ...ordered.filter(primary),
    ...selected,
    ...ordered.filter((p) => !primary(p)),
    ...demonstration(recording, topics),
  ];
}
