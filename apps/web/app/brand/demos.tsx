"use client";

import { FOOTNOTE_MARK } from "@ws/quran";
import {
  type BookBlock,
  BookFlow,
  Dock,
  DockButton,
  DockChipOption,
  DockField,
  DockOptions,
  DockStatus,
  PageSheet,
  Verse,
  WordRow,
} from "@ws/reader";
import {
  ArabicInline,
  Artwork,
  Bars,
  BookGlyph,
  Breadcrumbs,
  Button,
  CardTab,
  CardTabAdd,
  CardTabs,
  Checkbox,
  ChevronGlyph,
  Chip,
  ChipGroup,
  Disclosure,
  DisclosureGroup,
  DisclosureSwitch,
  Fact,
  Facts,
  FieldDialog,
  GearGlyph,
  HStack,
  InPlaceText,
  Input,
  Line,
  Menu,
  Option,
  OptionList,
  PickAdd,
  PickerButton,
  PickTile,
  PickTiles,
  Pill,
  PlayButton,
  PromptSamples,
  RefreshButton,
  SearchField,
  Segmented,
  SegmentedItem,
  Setup,
  SetupChoice,
  SetupText,
  Sheet as SheetPrimitive,
  Shell,
  Stages,
  Statement,
  Switch,
  Table,
  TableRow,
  Text,
  TextArea,
  TextButton,
  ThinkingStar,
  Unfold,
  useToast,
  VStack,
  Waveform,
} from "@ws/ui";
import { useRef, useState } from "react";
import { timeOfDay } from "../../lib/format";

export function Sheet() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState("en");
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open sheet</Button>
      <SheetPrimitive
        open={open}
        onClose={() => setOpen(false)}
        title="Choose a translation"
        note="Applies to every sura and to search results."
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setOpen(false)}>
              Save
            </Button>
          </>
        }
      >
        <OptionList>
          <Option
            title="Authorized English"
            subtitle="Rashad Khalifa, with footnotes and subtitles"
            selected={picked === "en"}
            onClick={() => setPicked("en")}
          />
          <Option
            title="Arabic only"
            subtitle="Uthmani script"
            selected={picked === "ar"}
            onClick={() => setPicked("ar")}
          />
          <Option
            title="Turkish"
            subtitle="Teslimolanlar, a community translation"
            selected={picked === "tr"}
            onClick={() => setPicked("tr")}
          />
        </OptionList>
      </SheetPrimitive>
    </>
  );
}

/** One value changed in the centered card: the field, Cancel and Save. */
export function FieldDialogDemo() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("Rashad Khalifa");
  const [draft, setDraft] = useState(name);
  return (
    <>
      <Button
        onClick={() => {
          setDraft(name);
          setOpen(true);
        }}
      >
        Change name
      </Button>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Name"
        canSave={draft.trim() !== name}
        onSave={() => {
          setName(draft.trim());
          setOpen(false);
        }}
      >
        <Input
          aria-label="Name"
          data-autofocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </FieldDialog>
    </>
  );
}

/** The menu from a picker: a few choices beside the control that opened it. */
export function MenuDemo() {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState("Most relevant");
  const choose = (o: string) => {
    setOrder(o);
    setOpen(false);
  };
  return (
    <>
      <PickerButton ref={anchor} open={open} onClick={() => setOpen((o) => !o)}>
        {order}
      </PickerButton>
      <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} aria-label="Order">
        <OptionList>
          {["Most relevant", "Book order", "Shortest first"].map((o) => (
            <Option key={o} title={o} selected={order === o} onClick={() => choose(o)} />
          ))}
        </OptionList>
      </Menu>
    </>
  );
}

/** Filters that toggle, a count, a dismiss, and the small size, each holding its own state. */
export function ChipsDemo() {
  const [scope, setScope] = useState("verses");
  const [kept, setKept] = useState(true);
  const scopes = [
    { id: "verses", label: "Verses", count: 248 },
    { id: "notes", label: "Footnotes", count: 31 },
    { id: "appendices", label: "Appendices", count: 6 },
  ];
  return (
    <VStack>
      <ChipGroup label="Scope">
        {scopes.map((s) => (
          <Chip key={s.id} selected={scope === s.id} count={s.count} onClick={() => setScope(s.id)}>
            {s.label}
          </Chip>
        ))}
        {kept ? (
          <Chip selected onDismiss={() => setKept(false)} dismissLabel="Remove the year">
            2024
          </Chip>
        ) : null}
      </ChipGroup>
      <ChipGroup label="Sources">
        {["Quran", "Appendix 1", "Sura 2 notes"].map((s, i) => (
          <Chip key={s} size="small" selected={i === 0}>
            {s}
          </Chip>
        ))}
      </ChipGroup>
      {kept ? null : <TextButton onClick={() => setKept(true)}>Put the year back</TextButton>}
    </VStack>
  );
}

/** A switch, a checkbox, and the settings group they sit in. */
export function SettingsDemo() {
  const [arabic, setArabic] = useState(true);
  const [transparent, setTransparent] = useState(false);
  const [agreed, setAgreed] = useState(false);
  return (
    <VStack spacing="md">
      <HStack spacing="md">
        <Switch aria-label="Show Arabic" checked={arabic} onChange={setArabic} />
        <Text as="span" font="label-sm">
          Show Arabic
        </Text>
      </HStack>
      <Checkbox checked={agreed} onChange={setAgreed}>
        I confirm this is my own account and the religion I state is my own.
      </Checkbox>
      <DisclosureGroup>
        <Disclosure summary={<Text as="span">Advanced</Text>}>
          <Text font="subhead">What opens is padded to the row's text.</Text>
        </Disclosure>
        <DisclosureSwitch label="Transparent" checked={transparent} onChange={setTransparent} />
      </DisclosureGroup>
    </VStack>
  );
}

/** The search capsule and a paragraph field, both with their own words. */
export function FieldsDemo() {
  const [query, setQuery] = useState("");
  return (
    <VStack>
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder="Search the Quran"
        aria-label="Search"
      />
      <Input placeholder="Name" aria-label="Name" />
      <Input defaultValue="Rashad Khalifa" aria-label="Name" />
      <Input placeholder="Unavailable offline" disabled aria-label="Name" />
      <TextArea placeholder="A note for the reviewer" aria-label="Note" rows={3} />
    </VStack>
  );
}

/** Every wait: the star in a glyph's slot and in the middle of a surface, with messages. */
export function WaitsDemo() {
  return (
    <HStack spacing="lg" alignment="top">
      <ThinkingStar label="Loading" />
      <ThinkingStar
        label="Writing"
        size="large"
        messages={["Reading the verses", "Checking the appendices", "Writing the overview"]}
      />
    </HStack>
  );
}

/** A prompt that suggests what to type. */
export function PromptDemo() {
  return <PromptSamples lead="Search" samples={["mercy", "2:255", "the heifer"]} shortcut="K" />;
}

/** The dock drawn in place: closed it is a status, open a field with suggestions above it. */
export function DockDemo() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  return (
    <Dock
      label="Dock"
      placement="inline"
      open={open}
      onClose={() => setOpen(false)}
      contentKey={open ? "field" : "status"}
      leading={
        <DockButton aria-label="Back">
          <ChevronGlyph className="rotate-180" />
        </DockButton>
      }
      trailing={
        <DockButton aria-label="Settings">
          <GearGlyph />
        </DockButton>
      }
      panel={
        <DockOptions aria-label="Suggestions">
          <DockChipOption
            meta="Everything"
            selected
            href="#dock"
            onClick={(e) => e.preventDefault()}
          >
            {query || "mercy"}
          </DockChipOption>
          <DockChipOption meta="Sura 2" order={1} href="#dock" onClick={(e) => e.preventDefault()}>
            The Heifer
          </DockChipOption>
        </DockOptions>
      }
    >
      {open ? (
        <DockField
          value={query}
          onChange={setQuery}
          autoFocus
          placeholder="Words, a phrase, 2:255, or a sura"
          aria-label="Search"
        />
      ) : (
        <DockStatus
          glyph={<BookGlyph />}
          title="The Heifer"
          caption="Sura 2"
          onClick={() => setOpen(true)}
        />
      )}
    </Dock>
  );
}

/** The page sheet over the gallery, holding a short page. */
export function PageSheetDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open page sheet</Button>
      <PageSheet open={open} onClose={() => setOpen(false)} label="The Key">
        <Shell width="narrow">
          <Text as="h1" font="title" className="mb-lg">
            Sura 1, The Key
          </Text>
          <Verse
            verseKey="1:1"
            number={1}
            text="In the name of GOD, Most Gracious, Most Merciful."
            footnoteMark={FOOTNOTE_MARK}
          />
          <Verse
            verseKey="1:2"
            number={2}
            text="Praise be to GOD, Lord of the universe."
            footnoteMark={FOOTNOTE_MARK}
          />
        </Shell>
      </PageSheet>
    </>
  );
}

const MODES = ["Verses", "Reading"] as const;

/** The segmented control at both sizes, held in state here rather than the URL. */
export function SegmentedDemo({ size }: { size?: "large" }) {
  const [mode, setMode] = useState<(typeof MODES)[number]>("Verses");
  return (
    <Segmented aria-label="Reading mode" {...(size ? { size } : {})}>
      {MODES.map((m) => (
        <SegmentedItem key={m} as="button" selected={m === mode} onClick={() => setMode(m)}>
          {m}
        </SegmentedItem>
      ))}
    </Segmented>
  );
}

const BASMALAH = [
  { arabic: "بِسْمِ", transliterated: "bis'mi", gloss: "In (the) name", root: "س م و" },
  { arabic: "ٱللَّهِ", transliterated: "l-lahi", gloss: "(of) God", root: "ا ل ه" },
  { arabic: "ٱلرَّحْمَـٰنِ", transliterated: "l-raḥmāni", gloss: "Most Gracious", root: "ر ح م" },
  { arabic: "ٱلرَّحِيمِ", transliterated: "l-raḥīmi", gloss: "Most Merciful", root: "ر ح م" },
];

/** A verse word by word on its card, with the glance the reader gives it. */
export function WordsDemo() {
  const [chosen, setChosen] = useState<number | null>(null);
  return (
    <Verse
      verseKey="demo-1:1"
      anchor={false}
      number={1}
      text="In the name of GOD, Most Gracious, Most Merciful."
      footnoteMark={FOOTNOTE_MARK}
      surface="card"
      href="#words"
      words={
        <WordRow
          aria-label="Verse 1:1, word by word"
          words={BASMALAH}
          selected={chosen}
          onChoose={(i) => setChosen(chosen === i ? null : i)}
          glance={(i) => (
            <VStack spacing="xs" padding="md">
              <Text font="heading">
                <ArabicInline>{BASMALAH[i]?.root}</ArabicInline>
              </Text>
              <Text font="caption">The root, its first senses, and how many words share it</Text>
            </VStack>
          )}
        />
      }
      showArabic={false}
    />
  );
}

const KEY: BookBlock[] = [
  { kind: "title", id: "demo-title", text: "The Key", sub: "الفاتحة" },
  {
    kind: "verse",
    id: "demo-1:1",
    number: 1,
    text: `In the name of GOD, Most Gracious, Most Merciful.${FOOTNOTE_MARK}`,
    notes: ["The Basmalah consists of 19 Arabic letters. See Appendix 1."],
  },
  {
    kind: "verse",
    id: "demo-1:2",
    number: 2,
    text: "Praise be to GOD, Lord of the universe.",
    notes: [],
  },
  { kind: "verse", id: "demo-1:3", number: 3, text: "Most Gracious, Most Merciful.", notes: [] },
  { kind: "verse", id: "demo-1:4", number: 4, text: "Master of the Day of Judgment.", notes: [] },
  {
    kind: "verse",
    id: "demo-1:5",
    number: 5,
    text: "You alone we worship; You alone we ask for help.",
    notes: [],
  },
  { kind: "verse", id: "demo-1:6", number: 6, text: "Guide us in the right path;", notes: [] },
  {
    kind: "verse",
    id: "demo-1:7",
    number: 7,
    text: "the path of those whom You blessed; not of those who have deserved wrath, nor of the strayers.",
    notes: [],
  },
];

/** The book as a sura of printed prose. */
export function BookDemo() {
  return <BookFlow blocks={KEY} footnoteMark={FOOTNOTE_MARK} label="Sura 1, The Key" />;
}

/**
 * A table of every row kind: a row that opens, a row with a switch, and the one that failed, which
 * says so in words, as every row does; no mark stands beside them.
 */
export function TableDemo() {
  const [on, setOn] = useState(true);
  const [picked, setPicked] = useState(0);
  return (
    <Table
      label="Table demo"
      expandable
      columns={[
        { key: "finished", header: "Finished" },
        { key: "result", header: "Result" },
        { key: "cards", header: "Cards", kind: "mono", alignment: "trailing" },
        { key: "took", header: "Took", kind: "mono", alignment: "trailing", wide: true },
        { key: "model", header: "Model", wide: true },
        { key: "on", header: "Shown", kind: "control", alignment: "trailing" },
      ]}
      footer="3 of 3 runs"
    >
      <TableRow
        selected={picked === 0}
        onSelect={() => setPicked(0)}
        cells={{
          finished: "Sep 26, 2026, 3:04 AM",
          result: "Published",
          cards: 41,
          took: "13s",
          model: "claude-sonnet-5",
          on: <Switch aria-label="Shown" checked={on} onChange={setOn} />,
        }}
        detail={<Text font="subhead">41 cards read back. Cache refreshed.</Text>}
      />
      <TableRow
        selected={picked === 1}
        onSelect={() => setPicked(1)}
        cells={{
          finished: "Sep 25, 2026, 3:02 AM",
          result: "Failed",
          cards: 0,
          took: "9s",
          model: "claude-sonnet-5",
        }}
        detail={<Text font="subhead">Two cards cited a verse that does not exist.</Text>}
      />
      <TableRow
        selected={picked === 2}
        onSelect={() => setPicked(2)}
        cells={{
          finished: "Sep 24, 2026, 3:03 AM",
          result: "Published",
          cards: 38,
          took: "12s",
          model: "claude-sonnet-5",
        }}
      />
    </Table>
  );
}

/** What one thing is: names in a fitted column, each value beside its name, and a setting. */
export function FactsDemo() {
  const [on, setOn] = useState(true);
  const [ai, setAi] = useState(false);
  return (
    <Facts label="Facts demo">
      <Fact name="Kind">Book</Fact>
      <Fact name="Passages">1,204</Fact>
      <Fact name="On">
        <Switch aria-label="On" checked={on} onChange={setOn} />
      </Fact>
      <Fact name="Failed to index">2</Fact>
      <Fact name="Use in AI" detail="Its passages may be read by SubmissionAI once published.">
        <Switch aria-label="Use in AI" checked={ai} onChange={setAi} />
      </Fact>
      <Fact name="Source" href="#records">
        Open the source
      </Fact>
    </Facts>
  );
}

/** Three choices, one picked, as a sheet lists them, and a row that opens a setting. */
export function OptionsDemo() {
  const [picked, setPicked] = useState("book");
  const options = [
    { id: "relevance", title: "Most relevant", subtitle: "The closest matches first" },
    { id: "book", title: "Book order", subtitle: "Sura by sura, verse by verse" },
    { id: "length", title: "Shortest first" },
  ];
  return (
    <OptionList>
      {options.map((o) => (
        <Option
          key={o.id}
          title={o.title}
          subtitle={o.subtitle}
          selected={picked === o.id}
          onClick={() => setPicked(o.id)}
        />
      ))}
      <Option title="Translation" value="English" opens />
    </OptionList>
  );
}

/** The bars with a day to point at, as the AI tab draws a provider's bill. */
export function BarsDemo() {
  const days = [3, 8, 0, 12, 7, 15, 4, 9, 11, 2, 6, 14];
  return (
    <Bars
      label="Bars demo"
      bars={days.map((v, i) => ({
        key: String(i),
        value: v,
        text: `$${v.toFixed(2)}`,
        label: `Day ${i + 1}`,
        detail: v ? `${v * 40} requests` : "Nothing",
        tone: i === 2 ? "quiet" : i === 9 ? "danger" : "accent",
      }))}
      caption="A demo bill. Red, a day with a fault."
    />
  );
}

/** The trail of places: as a line, and as a panel's head with the place's name as its title. */
export function BreadcrumbsDemo({ heading = false }: { heading?: boolean }) {
  return (
    <Breadcrumbs
      heading={heading}
      items={[
        { label: "AI", href: "#dashboard" },
        { label: "Internal", href: "#dashboard" },
        { label: "Books" },
      ]}
      trailing={<Pill tone="success">Indexed</Pill>}
    />
  );
}

/** A reading that says when it was taken, with the refresh that shows once it has stood. */
export function RefreshDemo() {
  const [at, setAt] = useState(() => new Date());
  return (
    <Text font="caption">
      Updated {timeOfDay(at)}
      <RefreshButton onRefresh={() => setAt(new Date())} />
    </Text>
  );
}

/** A toast, said once per press: the plain one and the danger one. */
export function ToastDemo() {
  const { toast, show } = useToast();
  return (
    <HStack spacing="sm">
      <Button onClick={() => show("Sent to Safari on Mac. It arrives in a few seconds.")}>
        Say it
      </Button>
      <Button onClick={() => show("One test a minute. Try again shortly.", "danger")}>
        Refuse it
      </Button>
      {toast}
    </HStack>
  );
}

const PICKS = [
  { id: "desert", label: "Deep desert", kind: "waves", tone: "amber" },
  { id: "organ", label: "Cathedral organ", kind: "rays", tone: "plum" },
  { id: "water", label: "Still water", kind: "rings", tone: "teal" },
] as const;

/** One of a set chosen by its picture, and the way to add one. */
export function PicksDemo() {
  const [pick, setPick] = useState<string | null>("desert");
  return (
    <PickTiles label="Sound">
      {PICKS.map((p) => (
        <PickTile
          key={p.id}
          label={p.label}
          picture={<Artwork src={null} seed={p.id} size="fill" drawing={p} />}
          selected={pick === p.id}
          onSelect={() => setPick(pick === p.id ? null : p.id)}
        />
      ))}
      <PickAdd label="Add sound" selected={pick === "add"} onSelect={() => setPick("add")} />
    </PickTiles>
  );
}

/** A few things of one kind, each a card that switches what follows. */
export function CardTabsDemo() {
  const [chosen, setChosen] = useState<string>(PICKS[0]?.id ?? "");
  return (
    <CardTabs label="Sound">
      {PICKS.map((p, i) => (
        <CardTab
          key={p.id}
          as="button"
          picture={<Artwork src={null} seed={p.id} drawing={p} />}
          label={p.label}
          note={i ? `${i} kept` : "2 to hear"}
          selected={chosen === p.id}
          onClick={() => setChosen(p.id)}
        />
      ))}
      <CardTabAdd label="Add sound" onSelect={() => setChosen("")} />
    </CardTabs>
  );
}

/** The line that makes a thing, saying what it heard. */
export function LineDemo() {
  const [said, setSaid] = useState("");
  const { toast, show } = useToast();
  return (
    <>
      <Line
        label="What the track should be"
        placeholder="A verse, a moment, or a feeling"
        value={said}
        onChange={setSaid}
        onSend={() => {
          if (!said.trim()) return show("Say what it should be.");
          show(`Heard: ${said.trim()}`);
          setSaid("");
        }}
        action="Make it"
        note={said.trim() ? "Two takes" : null}
        accessory={<Button>Add recording</Button>}
      />
      {toast}
    </>
  );
}

/** What a thing is made with, before it is made. */
export function SetupDemo() {
  const [title, setTitle] = useState("");
  const [voice, setVoice] = useState<"sung" | "plain">("sung");
  const [words, setWords] = useState("God alone");
  return (
    <Setup label="How it is made">
      <SetupText
        label="Title"
        value={title}
        onChange={setTitle}
        placeholder="Named for you"
        settled
      />
      <SetupChoice
        label="Voice"
        value={voice}
        options={[
          { value: "sung", label: "Vocals" },
          { value: "plain", label: "Instrumental" },
        ]}
        onChange={setVoice}
      />
      <Unfold open={voice === "sung"}>
        <SetupText
          label="Words"
          lines
          settled
          value={words}
          onChange={setWords}
          placeholder="Written for you"
        />
      </Unfold>
    </Setup>
  );
}

/** Work made in steps, the second under way. */
export function StagesDemo() {
  return (
    <Stages
      label="Writing the music"
      stages={[
        { label: "Idea", state: "done" },
        { label: "Music", state: "now", usual: 25 },
        { label: "Recording", state: "next" },
      ]}
    />
  );
}

/** A thing said as a sentence: a word that changes, one that is missing and one that leads. */
export function StatementDemo() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Statement
      parts={[
        "By ",
        { key: "by", text: "Yusuf" },
        ", from ",
        { key: "from", text: "Sura 12:4-20" },
        ". Filed under ",
        { key: "genre", text: "which genre", missing: true },
        ", beside ",
        { key: "others", text: "12 others", leads: true },
        ".",
      ]}
      open={open}
      onPress={(key) => setOpen(open === key ? null : key)}
    />
  );
}

/** A name and a note, edited where they stand. */
export function InPlaceDemo() {
  const [name, setName] = useState("The Well");
  const [note, setNote] = useState("Quiet, then the caravan arrives.");
  return (
    <VStack spacing="md" alignment="leading">
      <InPlaceText
        label="Title"
        value={name}
        font="heading"
        onSave={async (v) => {
          setName(v);
          return null;
        }}
      />
      <InPlaceText
        label="Note"
        value={note}
        font="body"
        multiline
        placeholder="A few words about it"
        onSave={async (v) => {
          setNote(v);
          return null;
        }}
      />
    </VStack>
  );
}

const PEAKS = Array.from({ length: 120 }, (_, i) => 30 + 60 * Math.abs(Math.sin(i / 13)));

/** A recording's parts, one of them pointed at. */
export function WaveformDemo() {
  const [at, setAt] = useState(40);
  const [part, setPart] = useState<number | null>(1);
  return (
    <Waveform
      peaks={PEAKS}
      duration={120}
      at={at}
      onSeek={setAt}
      label="Position in The Well"
      parts={[
        { name: "The well", seconds: 40 },
        { name: "The caravan", seconds: 40 },
        { name: "Sold for little", seconds: 40 },
      ]}
      part={part}
      onPart={(i) => setPart(i === part ? null : i)}
    />
  );
}

/** The three looks of play, each its own. */
export function PlayDemo() {
  const [on, setOn] = useState<string | null>(null);
  return (
    <HStack>
      {(["accent", "ink", "quiet"] as const).map((variant) => (
        <PlayButton
          key={variant}
          playing={on === variant}
          onClick={() => setOn(on === variant ? null : variant)}
          label={`Sample, ${variant}`}
          variant={variant}
        />
      ))}
    </HStack>
  );
}
