"use client";

import {
  Chip,
  cn,
  EditGlyph,
  focusRing,
  HStack,
  InPlaceText,
  Line,
  LiquidGlass,
  PickAdd,
  PickTile,
  PickTiles,
  Statement,
  type StatementWord,
  Text,
  Unfold,
  useToast,
  VStack,
} from "@ws/ui";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type Recording, RecordingProvider } from "../../../../components/recording";
import { ShelfName } from "../../../../components/shelf-name";
import { tried } from "../../../../lib/dashboard/refusals";
import { useEditAccess } from "../edit-access";
import { useDashboardPath } from "../frame";
import { Poll } from "../poll";
import { useRecordCrumb } from "../tool-panel";
import { answersOf, wordOf } from "./words";

/** A save as a page awaits it: null once it is kept, or the reason a person reads. */
export type Save = Promise<string | null>;

export interface FlowChoice {
  value: string;
  label: string;
  /** What it is known by. A word whose choices all have one is chosen by its pictures. */
  picture?: ReactNode;
}

/**
 * A word of the page's sentence that can change. It opens its few `choices` beneath the sentence,
 * or asks in the Line, or both: then the last choice (`ask.more`) is the way to say another.
 */
export interface FlowWord extends StatementWord {
  choices?: readonly FlowChoice[];
  /** The choice that stands. */
  value?: string | undefined;
  ask?: {
    /** The question, as the Line shows it. */
    prompt: string;
    /** What stands now, in the Line to be changed. */
    value?: string | undefined;
    /** The last choice's words: "Someone else", "Another day". */
    more?: string;
  };
  /** Opens a part of the page where it is changed with others, in place of choices or a question. */
  opens?: (() => void) | undefined;
  /** Saves a choice's value, or, where `said` is true, what was typed. */
  save?: ((value: string, said: boolean) => Save) | undefined;
}

/** What the Line at the foot does while no word is asking. */
export interface FlowLine {
  /** The field's name, read aloud. */
  label: string;
  placeholder: string;
  /** The part of the page it speaks about. */
  about?: { label: string; onClear: () => void } | undefined;
  /** Keep the action named even after typing. */
  submitLabel?: string;
  pending?: boolean;
  /** The button's words while nothing is typed, where sending nothing does something. */
  whenEmpty?: string | undefined;
  /** A glyph before those words. */
  icon?: ReactNode;
  send: (said: string) => Save;
}

interface FlowValue {
  editable: boolean;
  /** The word whose choices are open, or that the Line is asking for. */
  open: string | null;
  press: (word: FlowWord) => void;
  /** Closes the open word, for something else of the page that opens: one thing is open at a time. */
  close: () => void;
  /** Opens a word by its key, for an act that finds something still missing. */
  need: (key: string) => void;
  ask: (word: FlowWord) => void;
  choose: (word: FlowWord, value: string) => void;
  /** Awaits a save and says what came of it, with Undo where there is a way back. */
  run: (save: Save, said?: string, undo?: () => Save) => Promise<boolean>;
  say: (text: string, tone?: "plain" | "danger") => void;
  /** Puts the cursor in the Line at the foot. */
  focusLine: () => void;
  /** Tells the page the words it holds, so `need` finds them. */
  hold: (words: readonly FlowWord[]) => () => void;
}

const FlowContext = createContext<FlowValue | null>(null);

export function useFlow(): FlowValue {
  const flow = useContext(FlowContext);
  if (!flow) throw new Error("This belongs inside a Flow.");
  return flow;
}

/**
 * A page that is one thing and one line to change it with, in place of a sheet of fields: what it
 * is said as a sentence (`FlowWords`), its parts beneath, and at the foot the Line, which asks for
 * the word being changed and otherwise takes what `line` says. The frame keeps which word is open,
 * the one player, every save's toast with its Undo, and what someone who may only read does not
 * see; a section brings its data and its words. `docs/Features/dashboard.md`, One flow.
 */
export function Flow({
  line,
  live = false,
  after,
  children,
}: {
  line?: FlowLine | undefined;
  /** What is heard once a recording ends, by its id: the next of a run, or null to stop there. */
  after?: ((id: string) => Recording | null) | undefined;
  /** Something of it is being made elsewhere: the page reads again until it is done. */
  live?: boolean;
  children: ReactNode;
}) {
  const editable = useEditAccess();
  const { toast, show } = useToast();
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState<FlowWord | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const held = useRef(new Set<readonly FlowWord[]>());

  const say = useCallback<FlowValue["say"]>((text, tone = "plain") => show(text, tone), [show]);
  const run = useCallback<FlowValue["run"]>(
    async (save, said, undo) => {
      const why = await tried(save);
      if (why) show(why, "danger");
      else if (said)
        show(said, "plain", undo ? { label: "Undo", onClick: () => void run(undo()) } : undefined);
      return !why;
    },
    [show],
  );
  const close = useCallback(() => {
    setOpen(null);
    setAsking(null);
    setDraft("");
  }, []);
  const focusLine = useCallback(() => {
    // The Line may be drawn by the press that asks for it.
    requestAnimationFrame(() => {
      const el = field.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, []);
  const ask = useCallback(
    (word: FlowWord) => {
      setOpen(word.key);
      setAsking(word);
      setDraft(word.ask?.value ?? "");
      focusLine();
    },
    [focusLine],
  );
  const press = useCallback(
    (word: FlowWord) => {
      if (open === word.key) return close();
      if (word.opens) {
        close();
        return word.opens();
      }
      if (!word.choices) return ask(word);
      setAsking(null);
      setDraft("");
      setOpen(word.key);
    },
    [open, close, ask],
  );
  const choose = useCallback(
    (word: FlowWord, value: string) => {
      close();
      if (value !== word.value && word.save) void run(word.save(value, false));
    },
    [close, run],
  );
  const hold = useCallback((words: readonly FlowWord[]) => {
    held.current.add(words);
    return () => {
      held.current.delete(words);
    };
  }, []);
  const need = useCallback(
    (key: string) => {
      const word = wordOf([...held.current].flat(), key);
      if (word && open !== key) press(word);
    },
    [open, press],
  );

  const send = async () => {
    const said = draft.trim();
    setBusy(true);
    const kept = asking?.save
      ? await run(asking.save(said, true))
      : line
        ? await run(line.send(said))
        : false;
    setBusy(false);
    // What was refused stays in the Line to be put right.
    if (kept) close();
  };

  const value = useMemo(
    () => ({ editable, open, press, close, need, ask, choose, run, say, focusLine, hold }),
    [editable, open, press, close, need, ask, choose, run, say, focusLine, hold],
  );
  const shown = editable && (asking || line);
  return (
    <FlowContext.Provider value={value}>
      <RecordingProvider onFail={(why) => say(why, "danger")} after={after}>
        {children}
        {shown ? (
          <Line
            placement="foot"
            label={asking ? (asking.ask?.prompt ?? "") : (line?.label ?? "")}
            placeholder={asking ? (asking.ask?.prompt ?? "") : (line?.placeholder ?? "")}
            value={draft}
            onChange={setDraft}
            onSend={() => void send()}
            // A question is answered; nothing typed is no answer.
            submitLabel={asking ? undefined : line?.submitLabel}
            whenEmpty={asking ? undefined : line?.whenEmpty}
            icon={asking ? undefined : line?.icon}
            about={asking ? undefined : line?.about}
            asking={asking !== null}
            onEscape={() => {
              close();
              if (!asking) line?.about?.onClear();
            }}
            busy={busy || (!asking && line?.pending === true)}
            fieldRef={field}
          />
        ) : null}
        <Poll live={live} />
        {toast}
      </RecordingProvider>
    </FlowContext.Provider>
  );
}

/**
 * What the page's thing is, as a sentence whose words are pressed to change them, with the open
 * word's choices beneath: capsules, or pictures where each choice has one.
 */
export function FlowWords({ parts }: { parts: ReadonlyArray<string | FlowWord> }) {
  const { editable, open, press, ask, choose, hold } = useFlow();
  const words = useMemo(() => parts.filter((p): p is FlowWord => typeof p !== "string"), [parts]);
  useEffect(() => hold(words), [hold, words]);
  // The last one opened stays while its choices fold away.
  const [last, setLast] = useState(open);
  const pressed = open ? wordOf(words, open) : undefined;
  if (pressed && open !== last) setLast(open);
  const word = pressed ?? (last ? wordOf(words, last) : undefined);
  const choices = word ? answersOf(word) : null;
  return (
    <VStack spacing="md">
      <Statement
        // Someone who may only read still goes where a word leads.
        parts={
          editable
            ? parts
            : parts.map((p) => (typeof p === "string" || p.leads ? p : { ...p, still: true }))
        }
        open={open}
        onPress={(key) => {
          const next = wordOf(words, key);
          if (next) press(next);
        }}
      />
      <Unfold spacing="md" open={pressed !== undefined && choices !== null}>
        {word && choices ? (
          choices.pictures ? (
            <PickTiles label={word.text}>
              {choices.list.map((c) => (
                <PickTile
                  key={c.value}
                  label={c.label}
                  picture={c.picture}
                  selected={c.value === word.value}
                  onSelect={() => choose(word, c.value)}
                />
              ))}
              {word.ask?.more ? <PickAdd label={word.ask.more} onSelect={() => ask(word)} /> : null}
            </PickTiles>
          ) : (
            <HStack role="group" aria-label={word.text} spacing="xs" wrap>
              {choices.list.map((c) => (
                <Chip
                  key={c.value}
                  selected={c.value === word.value}
                  onClick={() => choose(word, c.value)}
                >
                  {c.label}
                </Chip>
              ))}
              {word.ask?.more ? <Chip onClick={() => ask(word)}>{word.ask.more}</Chip> : null}
            </HStack>
          )
        ) : null}
      </Unfold>
    </VStack>
  );
}

/** The page's own name as its title, edited where it stands. */
export function FlowName({
  label,
  value,
  save,
  above,
  section,
}: {
  label: string;
  value: string;
  /** Saves another name; without it the name is only read. */
  save?: ((value: string) => Save) | undefined;
  /** What it is kept in, on the way down to it. Held steady by the page. */
  above?: readonly { label: string; href: string }[] | undefined;
  /** The section's own page as it was left, for the way back up to it. */
  section?: string | undefined;
}) {
  // The way down to the page, in the row above it, ends on this name.
  const crumb = useRecordCrumb();
  const path = useDashboardPath();
  // Before the page is painted, so the way down is whole as the page comes in.
  useLayoutEffect(() => {
    crumb({ title: value, path, above, section });
    return () => crumb(null);
  }, [crumb, value, path, above, section]);
  return (
    <h1 className="min-w-0">
      <Renamed label={label} value={value} font="page-title" save={save} />
    </h1>
  );
}

/** A name edited where it stands, what went wrong said in the page's toast. */
function Renamed({
  label,
  value,
  font,
  save,
}: {
  label: string;
  value: string;
  font: "page-title" | "title";
  save?: ((value: string) => Save) | undefined;
}) {
  const { editable, say } = useFlow();
  return (
    <InPlaceText
      label={label}
      value={value}
      font={font}
      onSave={
        editable && save
          ? async (next) => {
              const why = await tried(save(next));
              if (why) say(why, "danger");
              return why;
            }
          : undefined
      }
    />
  );
}

interface Prose {
  /** They are being written, so for now they are only read. */
  still?: boolean;
  value: string;
  save: (value: string) => Save;
  placeholder?: string;
  font?: "body" | "reading" | "arabic";
}

/** Words of several lines, edited where they stand, as part of what they stand among. */
export function FlowProse({
  label,
  value,
  save,
  placeholder,
  font = "body",
  still = false,
}: Prose & { label: string }) {
  const { editable, say } = useFlow();
  if (!editable && !value) return null;
  return (
    <VStack width="reading">
      <InPlaceText
        label={label}
        value={value}
        font={font}
        multiline
        // As wide as its column however short its lines, as a page of words stands.
        className="w-full"
        {...(placeholder ? { placeholder } : {})}
        onSave={
          editable && !still
            ? async (next) => {
                const why = await tried(save(next));
                if (why) say(why, "danger");
                return why;
              }
            : undefined
        }
      />
    </VStack>
  );
}

/** Words or notes of several lines under a heading of their own. */
export function FlowText({
  title,
  action,
  ...prose
}: Prose & {
  title: string;
  /** Over the words, so what can be done about them stays put as they grow. */
  action?: ReactNode;
}) {
  const { editable } = useFlow();
  if (!editable && !prose.value) return null;
  return (
    <FlowPart title={title} action={action}>
      <FlowProse label={title} {...prose} />
    </FlowPart>
  );
}

/**
 * The page's picture, pressed to change it, with the pencil every editable part carries, or the
 * glyph of what pressing does at once.
 */
export function FlowPicture({
  label,
  open,
  glyph = <EditGlyph />,
  onPress,
  children,
}: {
  /** What pressing does: "Change the cover". */
  label: string;
  glyph?: ReactNode;
  /** Whether what it opens is open, where it opens something on the page. */
  open?: boolean | undefined;
  onPress: () => void;
  children: ReactNode;
}) {
  const { editable } = useFlow();
  if (!editable) return children;
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      onClick={onPress}
      className={cn("swell relative block w-full rounded-card", focusRing)}
    >
      {children}
      <span
        aria-hidden
        className="flow-picture-mark bar-float absolute inline-flex size-hit-sm items-center justify-center rounded-pill"
      >
        <LiquidGlass />
        {glyph}
      </span>
    </button>
  );
}

/**
 * A page's name and its sentence, touching as a title and its line do, then what can be done with it.
 * Every page and every chosen part opens with it, with a picture beside it or without.
 */
export function FlowIntro({
  name,
  parts,
  acts,
}: {
  name: ReactNode;
  parts?: ReadonlyArray<string | FlowWord> | undefined;
  /** Each says for itself who sees it. */
  acts?: ReactNode;
}) {
  return (
    <VStack spacing="md" className="min-w-0">
      <VStack spacing="xs" className="min-w-0">
        {name}
        {parts ? <FlowWords parts={parts} /> : null}
      </VStack>
      {acts ? <FlowActs>{acts}</FlowActs> : null}
    </VStack>
  );
}

/** One part of a page beneath its head, under a heading. */
export function FlowPart({
  title,
  href,
  add,
  action,
  children,
}: {
  title: string;
  /** The page of all it holds, where the part shows only the first of them. */
  href?: string | undefined;
  /**
   * What acts on this part alone, round glass buttons at the trailing end of its heading: its place
   * among the others (`arrows`), its Add (`SectionAdd`), the rest (`MoreMenu`), in that order.
   */
  add?: ReactNode;
  /** What else is done to it, over what it holds, so a part that grows never pushes it down. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <VStack as="section" spacing="md" className="min-w-0" aria-label={title}>
      <div className="flex justify-between gap-sm">
        <div className="min-w-0">
          {href ? (
            <ShelfName href={href} title={title} font="heading" level="h2" />
          ) : (
            <Text as="h2" font="heading">
              {title}
            </Text>
          )}
        </div>
        {add ? <div className="section-heading-add static shrink-0 gap-xs">{add}</div> : null}
      </div>
      {action ? <HStack spacing="sm">{action}</HStack> : null}
      {children}
    </VStack>
  );
}

/**
 * The head of a thing's page: its picture beside its name, its sentence and what can be done with
 * it, one above the other on a phone. `compact` is a small picture beside a name, where the page is
 * about what the thing holds; `wide` is a picture over it, uncropped, where the picture is the thing.
 * `details` is the rest of what is said of it, read on from the sentence as one block. It grows, so
 * then what can be done comes first, straight after the name.
 */
export function FlowHead({
  picture,
  name,
  parts,
  acts,
  details,
  compact = false,
  wide = false,
}: {
  picture: ReactNode;
  name: ReactNode;
  parts?: ReadonlyArray<string | FlowWord>;
  /**
   * Everything done to the whole of it, the act that leads first and its removal beside it, since
   * what stands beneath grows. Each says for itself who sees it.
   */
  acts?: ReactNode;
  details?: ReactNode;
  compact?: boolean;
  wide?: boolean;
}) {
  return (
    <header className="flow-head" data-compact={compact || undefined} data-wide={wide || undefined}>
      <div className="flow-picture min-w-0">{picture}</div>
      {details ? (
        <VStack spacing="md" className="min-w-0">
          {name}
          {acts ? <FlowActs>{acts}</FlowActs> : null}
          {parts ? <FlowWords parts={parts} /> : null}
          {details}
        </VStack>
      ) : compact ? (
        <>
          <FlowIntro name={name} parts={parts} />
          {/* On a phone they run under the picture too, where its column would stack them one by one. */}
          {acts ? <FlowActs className="flow-head-acts">{acts}</FlowActs> : null}
        </>
      ) : (
        <FlowIntro name={name} parts={parts} acts={acts} />
      )}
    </header>
  );
}

const FlowActs = ({ className, children }: { className?: string; children: ReactNode }) => (
  <HStack spacing="sm" wrap className={cn("empty:hidden", className)}>
    {children}
  </HStack>
);

/**
 * The one of several a page is on, beneath the CardTabs that choose it: its name, its sentence, what
 * can be done with it and all it holds. Give it a key of its own, so it enters as it is chosen.
 */
export function FlowChosen({
  label,
  name,
  save,
  parts,
  acts,
  children,
}: {
  /** Names the field its name is typed in: "Work". */
  label: string;
  name: string;
  /** Saves another name; without it the name is only read. */
  save?: ((value: string) => Save) | undefined;
  parts: ReadonlyArray<string | FlowWord>;
  acts?: ReactNode;
  children: ReactNode;
}) {
  return (
    <VStack as="section" spacing="xl" className="enter min-w-0" aria-label={name}>
      <FlowIntro
        name={
          <h2 className="min-w-0">
            <Renamed label={label} value={name} font="title" save={save} />
          </h2>
        }
        parts={parts}
        acts={acts}
      />
      {children}
    </VStack>
  );
}

/**
 * Everything on a flow's page, its parts a step apart, with room at the foot for the Line. `name`
 * is what the page opens on (its own `FlowName`, or a field that finds), close over what it leads
 * to. Keyed by its page, it comes in the way the reader went (`data-way`).
 */
export function FlowBody({ name, children }: { name?: ReactNode; children: ReactNode }) {
  return (
    <VStack spacing="md" className="flow-body enter min-w-0">
      {name}
      <VStack spacing="xl" className="min-w-0">
        {children}
      </VStack>
    </VStack>
  );
}
