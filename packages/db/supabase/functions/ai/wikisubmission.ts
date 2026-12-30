// WikiSubmission's own answers: the library is searched for the question, and Claude reasons from
// what it finds to an answer, citing verses by their keys and other passages by their numbers. In a
// chat it thinks first and may search again or read verses in full before it answers (tools.ts).
// The numbers are checked here: a citation of a passage that was not given is dropped, and what
// remains becomes the answer's sources. The requests themselves, their retry and what each
// settles at go through claude.ts.

import {
  type AiAnswer,
  type AnswerPart,
  type ChatTurn,
  MAX_TURN_CHARS,
  MAX_TURNS,
  type VerseLanguage,
} from "../_shared/contract/index.ts";
import { warn } from "../_shared/log.ts";
import { describe, inert, privateMark, readCitations } from "./citations.ts";
import { type Block, claude, Spending, USAGE_KEYS, type Usage } from "./claude.ts";
import { AiError } from "./errors.ts";
import { positionPassage, searchPositions } from "./library/positions.ts";
import { practiceEvidence } from "./library/practices.ts";
import { type LibraryPassage, searchLibrary, vectorFor } from "./library/search.ts";
import { workText } from "./library/work-text.ts";
import { chatModel, deepModel, fastModel } from "./models.ts";
import { counts, loadPrompts, promptsNow } from "./prompts.ts";
import { ReaderTranslation } from "./reader-translation.ts";
import { echoable, type StreamEvent } from "./stream.ts";
import { runTool, TOOLS } from "./tools.ts";
import { Writer } from "./writer.ts";

/**
 * An overview is a few sentences above search results; a chat is a conversation; a topic, a
 * sura and a document are the account at the top of a topic's, a sura's or an appendix's page,
 * written once and kept, so they read as a chat does. A theme and a figure are topics: their
 * rows keep a kind, and the account is written one way.
 */
export type Mode = "overview" | "chat" | "topic" | "sura" | "document";

/** How hard a model thinks before it answers, where it thinks at all. */
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/**
 * The model for a use. Overviews and a chat with Fast on (the default) take Haiku, the quick and
 * inexpensive model, which carries nearly all the traffic; a reader who turns Fast off gets
 * Sonnet, which reads more before it answers. A topic's account takes the chat's model.
 */
/**
 * Whether a reply ends on a question to the reader. Its last line of prose decides: closing
 * marks and footnote numbers are not its end.
 */
export const asksReader = (text: string) =>
  /[?؟？]$/.test(text.trim().replace(/[\s"'”’»)\]*_¹²³⁴⁵⁶⁷⁸⁹⁰]+$/u, ""));

/**
 * What the reader asked that the conversation's last reply was for, so the reply to their next
 * words can be told which question it may still owe an answer to: a lesson holds its answer
 * back, and may end on a question or on a word to go and look. Where replies that ended on a
 * question to the reader followed one another, the question is the first's. Empty in a chat
 * with no reply yet.
 */
export function askedBeforeReply(turns: ReadonlyArray<ChatTurn>): string {
  let at = turns.length - 1;
  if (turns[at]?.role !== "assistant") return "";
  while (at >= 3 && turns[at - 2].role === "assistant" && asksReader(turns[at - 2].text)) at -= 2;
  const before = turns[at - 1];
  return before?.role === "user" ? before.text.slice(0, MAX_TURN_CHARS) : "";
}

export const modelFor = (mode: Mode, deep: boolean) =>
  mode === "overview" ? fastModel() : deep ? deepModel() : chatModel();
/** Room for the answer, and in a chat for the thinking before it. */
const MAX_TOKENS: Record<Mode, number> = {
  overview: 700,
  chat: 12000,
  topic: 12000,
  sura: 16000,
  document: 16000,
};
/**
 * An overview's room on a model that cannot answer without thinking (Sonnet 5.5, an Opus 5): its
 * thinking counts against it, so it gets the room an answer needs after a short think.
 */
const THINKING_OVERVIEW_TOKENS = 6000;
const PASSAGES: Record<Mode, number> = {
  overview: 8,
  chat: 10,
  topic: 12,
  sura: 10,
  document: 10,
};
/** How many reviewed positions join the passages, numbered first; an account written ahead takes a few more. */
const POSITIONS: Record<Mode, number> = {
  overview: 3,
  chat: 6,
  topic: 6,
  sura: 4,
  document: 4,
};
/** How many rounds of tool calls a chat may make before it must answer with what it has. */
const TOOL_ROUNDS = 4;
/**
 * What a deeper answer (Fast off) does beyond a fast one, besides its model: it is shown this many
 * more passages and positions, may search and read for this many more rounds, and thinks at this
 * effort. Without these the two modes differed in their model alone, which is no difference a
 * reader could see. Reading more and thinking harder takes longer and more room, so it has its own
 * clock and room per round: on the fast chat's, a deeper answer ran out of either before it was
 * written. The leases that hold a chat while it is answered (`reserve_ai_chat`, `ai_chat_begin`)
 * outlast this clock.
 */
const DEEP = {
  passages: 6,
  positions: 2,
  rounds: 2,
  effort: "high" as Effort,
  maxTokens: 24_000,
  ms: 240_000,
};
/**
 * What a fast chat (Fast on, the default) is held to, so it answers soon: its first request
 * already carries the passages and positions, so two rounds cover a search or a read, and it
 * thinks briefly. An account written ahead keeps the chat's rounds and effort.
 */
const FAST = { rounds: 2, effort: "low" as Effort };
/**
 * The whole answer with its tool rounds. An account is written once and kept for every reader
 * after, so it may take longer than a reader waiting on a chat.
 */
const ANSWER_MS: Record<Mode, number> = {
  overview: 120_000,
  chat: 120_000,
  topic: 240_000,
  sura: 480_000,
  document: 480_000,
};

/** Said at the end of a chat answer the model did not finish. */
const CUT_SHORT = "This answer was cut short.";

type Message = { role: "user" | "assistant"; content: string | unknown[] };

/** What one answer cost: its model, its requests to Claude, and their tokens summed. */
export interface Spent {
  model: string;
  rounds: number;
  usage: Usage;
  /** Where the time went: the passages found, and the first part written, from the start. */
  timing?: { found_ms: number; first_ms?: number };
}

/** Adaptive thinking is for the current models; the 4.5 generation took a fixed budget or none. */
const thinks = (model: string) => !/-4-5\b/.test(model);
/**
 * Whether a model answers with its thinking turned off. Sonnet 5.5, Opus from 5.5 on and the Fable
 * models refuse the setting, so an overview on one of them thinks briefly instead.
 */
const stopsThinking = (model: string) =>
  thinks(model) && !/sonnet-5-5|opus-5-[5-9]|fable-5|mythos-5/.test(model);
/**
 * The models whose safety classifiers can decline a benign question. For them Anthropic retries a
 * decline on the model it recommends, inside the same request, so a false alarm is not an error.
 * Haiku 5.5 has no server-side fallback (as of the Claude 5 family), and a field the model does not take
 * fails the call, so it is not asked for one.
 */
const fallsBack = (model: string) => /opus-5|fable-5|mythos-5|sonnet-5-5/.test(model);

const textOf = (content: Block[]) =>
  content
    .filter((c): c is { type: "text"; text: string } => c.type === "text")
    .map((c) => c.text)
    .join("")
    .trim();

/**
 * Two searches' passages as one list of at most `count`, taken from each in turn and never twice,
 * so the second is heard even when the first alone would fill it: "proof?" after a question on the
 * Contact Prayers finds proofs in general by its own words, and the prayers only with the question
 * before it.
 */
export function mergePassages<T extends { id: string }>(
  first: readonly T[],
  second: readonly T[],
  count: number,
): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < Math.max(first.length, second.length) && out.length < count; i++) {
    for (const p of [first[i], second[i]]) {
      if (!p || seen.has(p.id) || out.length >= count) continue;
      seen.add(p.id);
      out.push(p);
    }
  }
  return out;
}

/**
 * One search's passages, and the other's only where the first found fewer than `count`. A reader
 * answering a question put to them names no subject: what "I'm not sure" finds by its own words
 * is talk that sounds like it, and none of it is what the reply was about.
 */
export function fillPassages<T extends { id: string }>(
  first: readonly T[],
  second: readonly T[],
  count: number,
): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const p of [...first, ...second]) {
    if (out.length >= count) break;
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

/** A follow-up this short ("proof?", "and why") is about what came before, not a new subject. */
export const leansOnBefore = (question: string) =>
  question.split(/\s+/).filter(Boolean).length <= 3;

/**
 * Answers from the library. A conversation's earlier turns go to Claude as they were, so "his
 * brothers" still means Joseph's, and the new question is marked as following them. The first
 * search is for the new question alone, so a change of subject is found on its own words; when
 * there was a question before, a second search for the two together fills in what the follow-up
 * left unsaid. Their passages are taken in turn, and their reviewed positions likewise, the
 * second search leading for a follow-up of a few words. A message that answers a question the
 * last reply put to the reader is read from the second search alone, the first only filling what
 * it left. A chat thinks, and may search again or read verses before it answers; an overview
 * answers at once from what the first search found.
 */
export async function answerFromLibrary(
  question: string,
  mode: Mode,
  signal: AbortSignal,
  turns: ChatTurn[] = [],
  {
    deep = false,
    cards = false,
    translation = "english",
    includePrivate = false,
    work,
    workChapter,
    onText,
    words,
    onUsage,
    budget = false,
    onModelStart,
    sources,
    sections,
    scope,
    effort = "medium",
    material,
    positions: withPositions = true,
    correct,
  }: {
    deep?: boolean;
    /** Whether the reader's client draws a verse cited on a line of its own as its card. */
    cards?: boolean;
    /** The translation those cards show, which the words marked on them are copied from. */
    translation?: VerseLanguage;
    /** Whether the reviewed positions lead the passages and may be searched; off for a comparison. */
    positions?: boolean;
    /**
     * Live reader requests reserve tokens against the service's daily ceilings, an overview's
     * against its own. `pnpm db ai:write` leaves this off: its `--max-dollars` holds it instead.
     */
    budget?: boolean;
    onModelStart?: () => void;
    /** How hard a thinking answer thinks. An account written ahead, once, may think harder. */
    effort?: Effort;
    /**
     * Text the answer is about, set in the message before the passages and never searched for: a
     * sura's verses, an appendix's text. The search embeds the question, which must stay short.
     */
    material?: string;
    /**
     * The library sources the reader narrowed the answer to: the first search and every search
     * Claude makes after it stay within them. Every source the caller may reach without them.
     */
    sources?: string[];
    /**
     * The Library sections the reader narrowed the answer to, by slug: the first search and every
     * search Claude makes after it stay within them. Every section without them.
     */
    sections?: string[];
    /** The narrowing as the reader named it ("Archives"), told to Claude beside the question. */
    scope?: string;
    /**
     * Whether the private sources (files an admin uploaded) may inform the answer. Only a
     * signed-in caller's chat asks for them: an overview and a stored account are read by anyone,
     * and an anonymous reader is answered from the public works alone, so nothing private can be
     * quoted to someone the site does not know.
     */
    includePrivate?: boolean;
    work?: string;
    workChapter?: number;
    /** For a reader watching a chat: the answer's text as it is written. */
    onText?: (part: AnswerPart) => void;
    /**
     * What the answer cost, told once it ends, a failed one included, if Claude replied at all.
     * Kept off the answer itself, which a reader is sent whole.
     */
    onUsage?: (spent: Spent) => void;
    /**
     * The subject's own words, when the question is built around them ("What does the Quran
     * teach about patience?"): the first search finds passages by these words and by the
     * question's meaning. Without them, by the question's own words, every one of which a
     * passage must hold.
     */
    words?: string;
    /**
     * Reads a finished answer and says what must be put right, or null when it stands. The answer
     * goes back to Claude with that once, and what comes then is returned as it is.
     */
    correct?: (text: string, signal: AbortSignal) => Promise<string | null>;
  } = {},
): Promise<AiAnswer> {
  const began = Date.now();
  const model = modelFor(mode, deep);
  // A deeper answer reads more, may do more and thinks harder; a fast chat is held short.
  const fastChat = mode === "chat" && !deep;
  const deepChat = mode === "chat" && deep;
  const within = AbortSignal.any([
    signal,
    AbortSignal.timeout(deepChat ? DEEP.ms : ANSWER_MS[mode]),
  ]);
  const passageCount = PASSAGES[mode] + (deep ? DEEP.passages : 0);
  const positionCount = POSITIONS[mode] + (deep ? DEEP.positions : 0);
  const rounds = deep ? TOOL_ROUNDS + DEEP.rounds : fastChat ? FAST.rounds : TOOL_ROUNDS;
  const thought: Effort = deep ? DEEP.effort : fastChat ? FAST.effort : effort;
  // A chat and an account think, and may search again and read verses; an overview answers at once.
  const chat = mode !== "overview";
  // An overview on a model that will not stop thinking thinks a little, with room for it.
  const briefThought = !chat && thinks(model) && !stopsThinking(model);
  const maxTokens = briefThought
    ? THINKING_OVERVIEW_TOKENS
    : deepChat
      ? DEEP.maxTokens
      : MAX_TOKENS[mode];
  const spending = new Spending(budget ? (chat ? "answers" : "overviews") : null);
  try {
    const lastAsked = (turns.filter((t) => t.role === "user").at(-1)?.text ?? "").slice(
      0,
      MAX_TURN_CHARS,
    );
    // A message that answers a question the last reply put to the reader is about what that
    // reply was for: "I'm not sure what to look at" names no subject of its own, and searched
    // alone it finds what is beside the point. So what the two together find is what it is
    // answered from. A follow-up of a few words may still be a new subject ("What is zakat?"),
    // so there the two searches share the list and the one with the question before it leads.
    const last = turns.at(-1);
    const answersReply = last?.role === "assistant" && asksReader(last.text);
    const before = (answersReply ? askedBeforeReply(turns) : "") || lastAsked;
    const together = `${before}\n${question}`;
    const joined = <T extends { id: string }>(own: T[], followed: T[], count: number) =>
      answersReply
        ? fillPassages(followed, own, count)
        : before && leansOnBefore(question)
          ? mergePassages(followed, own, count)
          : mergePassages(own, followed, count);
    // Each text is embedded once, for its passages and its positions alike.
    const asked = vectorFor(question, within);
    const askedTogether = before ? vectorFor(together, within) : undefined;
    const search = async (query: string, subject?: string, vector?: Promise<string | null>) =>
      searchLibrary(query, {
        count: passageCount,
        includePrivate,
        ...(work ? { work } : {}),
        signal: within,
        ...(sources?.length ? { sources } : {}),
        ...(sections?.length ? { sections } : {}),
        ...(subject ? { words: subject } : {}),
        ...(vector ? { vector: await vector } : {}),
      });
    // The reviewed positions that bear on the question lead the passages; a search for them that
    // fails leaves the answer to the passages alone rather than failing it. After an earlier
    // question they are sought as the passages are: for the message, and for the two together.
    const positionsFor = async (query: string, vector: Promise<string | null>) =>
      searchPositions(query, {
        count: positionCount,
        includePrivate,
        ...(work ? { work } : {}),
        ...(sections?.length ? { sections } : {}),
        vector: await vector,
        signal: within,
      });
    const reviewed = withPositions
      ? Promise.all([
          positionsFor(question, asked),
          askedTogether ? positionsFor(together, askedTogether) : [],
        ])
          .then(([own, followed]) => joined(own, followed, positionCount))
          .catch((error) => {
            if (within.aborted) throw error;
            warn("positions", error);
            return [];
          })
      : Promise.resolve([]);
    // The work a chat was begun on is given in its own words, ahead of any search: whole where it
    // fits, and then nothing in it is left to search for. One that cannot be read is searched.
    const about = work
      ? workText(work, within).catch((error) => {
          if (within.aborted) throw error;
          warn("work text", error);
          return null;
        })
      : Promise.resolve(null);
    const unlessWhole = async (find: () => Promise<LibraryPassage[]>) =>
      (await about)?.whole ? [] : await find();
    const [subject, primary, secondary, verses, positions, practice] = await Promise.all([
      about,
      unlessWhole(() => search(question, words, asked)),
      askedTogether
        ? unlessWhole(() => search(together, undefined, askedTogether))
        : Promise.resolve([]),
      counts(within),
      reviewed,
      mode === "chat" && !work
        ? practiceEvidence(question, before, { sources, sections, signal: within })
        : [],
      loadPrompts(within),
    ]);
    const foundMs = Date.now() - began;
    const told = promptsNow();
    const owed = mode === "chat" ? askedBeforeReply(turns) : "";
    const found = fillPassages(practice, joined(primary, secondary, passageCount), passageCount);
    const opened = subject?.passages ?? [];
    const passages = [
      ...positions.map(positionPassage),
      ...opened,
      ...found.filter((p) => !opened.some((o) => o.id === p.id)),
    ];
    // The verses in the reader's own translation too, where a card may show and mark them.
    const reader =
      cards && translation !== "english" ? new ReaderTranslation(translation, within) : undefined;
    await reader?.read(passages);
    const described = (p: LibraryPassage, n: number) => describe(p, n, reader?.lineFor(p));
    if (!passages.length && mode === "overview") {
      return { text: "The library has nothing on this yet.", sources: [], useful: false };
    }
    // A chat narrowed to a sura cites only that sura's verses; one narrowed to a book or an
    // appendix still cites any verse its passages quote.
    const verseCount = (c: number) =>
      workChapter !== undefined && workChapter !== c ? 0 : (verses.get(c) ?? 0);
    // The API wants the conversation to open with the reader, alternate, and end on the answer
    // before the new question.
    const messages: Message[] = [];
    for (const t of turns.slice(-MAX_TURNS)) {
      const last = messages.at(-1);
      if (last ? last.role === t.role : t.role !== "user") continue;
      messages.push({ role: t.role, content: t.text.slice(0, MAX_TURN_CHARS) });
    }
    if (messages.at(-1)?.role === "user") messages.pop();
    messages.push({
      role: "user",
      content: [
        material ? `<material>\n${inert(material)}\n</material>\n` : "",
        "Passages found for this question:",
        passages.length ? passages.map((p, i) => described(p, i + 1)).join("\n\n") : "(none)",
        "",
        // Said here, beside the question, as well as in the system prompt: this is where the
        // passages' own labels are freshest, and an answer that read them last opened on them.
        told.sources,
        mode === "chat" ? told.voice : "",
        owed
          ? `Before this message the reader asked: "${inert(owed)}", and your last reply was to that. ${told.lesson}`
          : "",
        positions.length
          ? `The first ${positions.length === 1 ? "passage is a position" : `${positions.length} passages are positions`} WikiSubmission's editors reviewed: a statement of what the work teaches, with the words that establish it and whose they are. ${told.positions}`
          : "",
        reader
          ? `The reader reads the Quran in ${reader.language}, so a verse's card shows it in ${reader.language}. A verse given here in English alone is shown with no words marked.`
          : "",
        subject
          ? `Passages ${positions.length + 1} to ${positions.length + opened.length} are ${subject.whole ? "the whole" : "the opening"} of "${inert(subject.title)}", in its own order: the work the reader has open and is asking about. ${told.work}`
          : scope
            ? `The reader narrowed this to ${scope}: draw on it alone.`
            : "",
        messages.length
          ? "This question follows the conversation above: read it as part of that conversation, and answer about what it refers to there."
          : "",
        `Question: ${question}`,
        mode === "chat" ? "" : told[mode],
      ]
        .filter(Boolean)
        .join("\n"),
    });

    const given = [...passages];
    const spent: Spent = {
      model,
      rounds: 0,
      usage: {
        input_tokens: 0,
        output_tokens: 0,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      },
      timing: { found_ms: foundMs },
    };
    // The first part written marks when the reader began to see an answer.
    const writer =
      onText && chat
        ? new Writer(
            (part) => {
              if (spent.timing && spent.timing.first_ms === undefined)
                spent.timing.first_ms = Date.now() - began;
              onText(part);
              // Footnoted as the finished answer will be, against the passages given so far, so
              // what a reader watches is what stands.
            },
            (raw) => readCitations(raw, given, verseCount).text,
          )
        : null;
    // Asked once to go on when a reply ends with nothing written.
    let nudged = false;
    let corrected = false;
    try {
      for (let round = 0; ; round++) {
        const reply = await claude(
          {
            model,
            max_tokens: maxTokens,
            messages,
            system: chat
              ? [told.system, told.paradigm, told.chat, ...(cards ? [told.cards] : [])].join("\n\n")
              : `${told.system}\n\n${told.paradigm}`,
            ...(chat
              ? {
                  tools: withPositions ? TOOLS : TOOLS.filter((t) => t.name !== "search_positions"),
                  // The last round answers with what it has.
                  tool_choice: { type: round < rounds ? "auto" : "none" },
                  // Each round resends the one before; caching it makes the next round cheap.
                  cache_control: { type: "ephemeral" },
                  ...(thinks(model)
                    ? { thinking: { type: "adaptive" }, output_config: { effort: thought } }
                    : {}),
                  ...(fallsBack(model) ? { fallbacks: "default" } : {}),
                }
              : // An overview is a few quick lines. The current models think unless told not to,
                // and thinking counts against its small room: Haiku 5.5 spent all of it thinking
                // and wrote nothing, so an overview says plainly not to, where the model allows it.
                briefThought
                ? {
                    thinking: { type: "adaptive" },
                    output_config: { effort: "low" },
                    ...(fallsBack(model) ? { fallbacks: "default" } : {}),
                  }
                : thinks(model)
                  ? { thinking: { type: "disabled" } }
                  : {}),
          },
          within,
          // A chat's rounds think and may write at length, so they stream whether watched or not.
          {
            stream: chat,
            spending,
            onModelStart,
            caller: signal,
            ...(writer ? { onEvent: (event: StreamEvent) => writer.event(event) } : {}),
          },
        );
        spent.rounds++;
        for (const k of USAGE_KEYS) spent.usage[k] += reply.usage[k] ?? 0;
        if (reply.stop_reason === "refusal") {
          const category = reply.stop_details?.category;
          throw new AiError("declined", `Claude declined${category ? ` (${category})` : ""}`);
        }
        // After a fallback partway through a round, the calls the declining model made are left out
        // of the turn sent back, so they are not run: their results would answer calls the API was
        // never shown.
        const echoed = echoable(reply.content);
        const calls = echoed.filter(
          (c): c is Extract<Block, { type: "tool_use" }> => c.type === "tool_use",
        );
        // Out of room: whatever text there is goes to a reader once, marked, and is never kept.
        if (reply.stop_reason === "max_tokens") {
          const text = textOf(reply.content);
          if (!text) throw new AiError("shape", "Claude ran out of room before any text");
          const { text: shown, sources } = readCitations(text, given, verseCount);
          return {
            text: mode === "chat" ? `${shown}\n\n${CUT_SHORT}` : shown,
            sources,
            truncated: true,
            ...privateMark(given),
          };
        }
        if (reply.stop_reason !== "tool_use" || !calls.length) {
          const text = textOf(reply.content);
          // After reading what it searched, a model now and then ends its turn having written
          // nothing; asked once to go on, it writes the answer.
          if (!text && reply.stop_reason === "end_turn" && !nudged) {
            nudged = true;
            const kept = echoed.filter((b) => b.type !== "text");
            if (kept.length) messages.push({ role: "assistant", content: kept });
            messages.push({ role: "user", content: "Write the answer now, in full." });
            continue;
          }
          if (!text)
            throw new AiError("shape", `Claude answered with no text (${reply.stop_reason})`);
          const { text: shown, sources } = readCitations(text, given, verseCount);
          const wrong = corrected ? null : await correct?.(shown, within);
          if (wrong) {
            corrected = true;
            messages.push({ role: "assistant", content: echoed });
            messages.push({ role: "user", content: wrong });
            continue;
          }
          return { text: shown, sources, ...privateMark(given) };
        }
        if (round >= rounds) throw new AiError("shape", "Claude exceeded the tool rounds");
        // The reply goes back with its thinking, as the API requires mid-turn, less what a fallback
        // left behind it.
        messages.push({ role: "assistant", content: echoed });
        const results = await Promise.all(
          calls.map(async (call) => {
            try {
              const content = await runTool(call.name, call.input ?? {}, {
                given,
                describe: described,
                ...(reader ? { reader } : {}),
                verseCount,
                includePrivate,
                ...(work ? { work, workChapter } : {}),
                ...(sources?.length ? { sources } : {}),
                ...(sections?.length ? { sections } : {}),
                signal: within,
              });
              return { type: "tool_result", tool_use_id: call.id, content };
            } catch (error) {
              if (error instanceof AiError && error.kind !== "input") throw error;
              const content = error instanceof Error ? error.message : String(error);
              return { type: "tool_result", tool_use_id: call.id, content, is_error: true };
            }
          }),
        );
        messages.push({ role: "user", content: results });
      }
    } finally {
      if (spent.rounds) onUsage?.(spent);
    }
  } finally {
    // Settled after the answer, whatever became of it: at nothing when no request was made.
    spending.settle();
  }
}
