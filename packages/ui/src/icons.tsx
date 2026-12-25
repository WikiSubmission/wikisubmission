import {
  AdjustmentsHorizontalIcon as AdjustmentsHorizontalIconDrawn,
  ArchiveBoxIcon as ArchiveBoxIconDrawn,
  ArrowDownIcon as ArrowDownIconDrawn,
  ArrowDownTrayIcon as ArrowDownTrayIconDrawn,
  ArrowPathIcon as ArrowPathIconDrawn,
  ArrowPathRoundedSquareIcon as ArrowPathRoundedSquareIconDrawn,
  ArrowRightEndOnRectangleIcon as ArrowRightEndOnRectangleIconDrawn,
  ArrowRightIcon as ArrowRightIconDrawn,
  ArrowsPointingInIcon as ArrowsPointingInIconDrawn,
  ArrowsPointingOutIcon as ArrowsPointingOutIconDrawn,
  ArrowsRightLeftIcon as ArrowsRightLeftIconDrawn,
  ArrowsUpDownIcon as ArrowsUpDownIconDrawn,
  ArrowUpOnSquareIcon as ArrowUpOnSquareIconDrawn,
  ArrowUpRightIcon as ArrowUpRightIconDrawn,
  BackwardIcon as BackwardIconDrawn,
  Bars2Icon as Bars2IconDrawn,
  Bars3Icon as Bars3IconDrawn,
  BellIcon as BellIconDrawn,
  BoltIcon as BoltIconDrawn,
  BookmarkIcon as BookmarkIconDrawn,
  BookOpenIcon as BookOpenIconDrawn,
  BuildingLibraryIcon as BuildingLibraryIconDrawn,
  CalendarIcon as CalendarIconDrawn,
  ChartPieIcon as ChartPieIconDrawn,
  ChatBubbleBottomCenterTextIcon as ChatBubbleBottomCenterTextIconDrawn,
  CheckIcon as CheckIconDrawn,
  ChevronDownIcon as ChevronDownIconDrawn,
  ChevronLeftIcon as ChevronLeftIconDrawn,
  ChevronRightIcon as ChevronRightIconDrawn,
  ChevronUpDownIcon as ChevronUpDownIconDrawn,
  ClockIcon as ClockIconDrawn,
  Cog6ToothIcon as Cog6ToothIconDrawn,
  DocumentDuplicateIcon as DocumentDuplicateIconDrawn,
  DocumentTextIcon as DocumentTextIconDrawn,
  EllipsisHorizontalIcon as EllipsisHorizontalIconDrawn,
  EllipsisVerticalIcon as EllipsisVerticalIconDrawn,
  EnvelopeIcon as EnvelopeIconDrawn,
  ExclamationCircleIcon as ExclamationCircleIconDrawn,
  EyeIcon as EyeIconDrawn,
  ForwardIcon as ForwardIconDrawn,
  GiftIcon as GiftIconDrawn,
  GlobeAltIcon as GlobeAltIconDrawn,
  HeartIcon as HeartIconDrawn,
  InformationCircleIcon as InformationCircleIconDrawn,
  KeyIcon as KeyIconDrawn,
  LanguageIcon as LanguageIconDrawn,
  LightBulbIcon as LightBulbIconDrawn,
  ListBulletIcon as ListBulletIconDrawn,
  MagnifyingGlassIcon as MagnifyingGlassIconDrawn,
  MapPinIcon as MapPinIconDrawn,
  MinusIcon as MinusIconDrawn,
  MoonIcon as MoonIconDrawn,
  MusicalNoteIcon as MusicalNoteIconDrawn,
  PauseIcon as PauseIconDrawn,
  PencilIcon as PencilIconDrawn,
  PencilSquareIcon as PencilSquareIconDrawn,
  PhoneIcon as PhoneIconDrawn,
  PhotoIcon as PhotoIconDrawn,
  PlayCircleIcon as PlayCircleIconDrawn,
  PlayIcon as PlayIconDrawn,
  PlusCircleIcon as PlusCircleIconDrawn,
  PlusIcon as PlusIconDrawn,
  QuestionMarkCircleIcon as QuestionMarkCircleIconDrawn,
  QueueListIcon as QueueListIconDrawn,
  SparklesIcon as SparklesIconDrawn,
  SpeakerWaveIcon as SpeakerWaveIconDrawn,
  SpeakerXMarkIcon as SpeakerXMarkIconDrawn,
  Square2StackIcon as Square2StackIconDrawn,
  Squares2X2Icon as Squares2X2IconDrawn,
  StarIcon as StarIconDrawn,
  StopIcon as StopIconDrawn,
  SunIcon as SunIconDrawn,
  TableCellsIcon as TableCellsIconDrawn,
  TrashIcon as TrashIconDrawn,
  UserIcon as UserIconDrawn,
  UsersIcon as UsersIconDrawn,
  VideoCameraIcon as VideoCameraIconDrawn,
  XMarkIcon as XMarkIconDrawn,
} from "@heroicons/react/24/outline";
import {
  BookmarkIcon as BookmarkFilledIconDrawn,
  CheckCircleIcon as CheckFilledIconDrawn,
  HeartIcon as HeartFilledIconDrawn,
  StarIcon as StarFilledIconDrawn,
} from "@heroicons/react/24/solid";
import { designTokens } from "@ws/tokens";
import type { ReactNode, SVGProps } from "react";
import { cn } from "./cn.ts";
import { COLOR, type Color } from "./text.tsx";

type GlyphProps = Omit<SVGProps<SVGSVGElement>, "color"> & { color?: Color };
const colorClass = (color: Color | undefined, className: string | undefined) =>
  cn(color && COLOR[color], className);

/*
 * The interface glyphs are Heroicons' 24 outline set, drawn in currentColor at a manifest icon
 * size. They are never redrawn: a name here is a mapping to one of theirs and nothing else, so
 * the set stays internally consistent and updates with the package.
 *
 * Each is wrapped rather than used directly so the app keeps one vocabulary (SearchGlyph, not
 * MagnifyingGlassIcon), so `color` works as it does on every other primitive, and so the size is
 * the manifest's rather than whatever a call site remembers to set. Heroicons ships no size of
 * its own, so every glyph takes the manifest's small icon; a call site that wants another manifest
 * size passes one, since props land after it. On iOS the same names map to SF Symbols.
 */
const SIZE = designTokens.icon.sm;

/*
 * Every glyph is drawn once, in the sprite the root layout sets at the top of the page
 * (`GlyphSprite`), and each use is a reference to it: a long sura sets a few glyphs on each of
 * hundreds of verses, and drawn in place every one had carried its whole outline.
 */
type Drawing = typeof PlayIconDrawn;
const DRAWINGS: Array<[id: string, Drawing]> = [];
function sprite(id: string, Drawn: Drawing) {
  DRAWINGS.push([id, Drawn]);
  return function Glyph(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" data-slot="icon" {...props}>
        <use href={`#glyph-${id}`} />
      </svg>
    );
  };
}
const AdjustmentsHorizontalIcon = sprite("adjustments-horizontal", AdjustmentsHorizontalIconDrawn);
const ArrowDownIcon = sprite("arrow-down", ArrowDownIconDrawn);
const ArrowDownTrayIcon = sprite("arrow-down-tray", ArrowDownTrayIconDrawn);
const ArrowPathIcon = sprite("arrow-path", ArrowPathIconDrawn);
const ArrowPathRoundedSquareIcon = sprite(
  "arrow-path-rounded-square",
  ArrowPathRoundedSquareIconDrawn,
);
const ArrowRightEndOnRectangleIcon = sprite(
  "arrow-right-end-on-rectangle",
  ArrowRightEndOnRectangleIconDrawn,
);
const ArrowRightIcon = sprite("arrow-right", ArrowRightIconDrawn);
const ArrowsPointingInIcon = sprite("arrows-pointing-in", ArrowsPointingInIconDrawn);
const ArrowsPointingOutIcon = sprite("arrows-pointing-out", ArrowsPointingOutIconDrawn);
const ArrowsRightLeftIcon = sprite("arrows-right-left", ArrowsRightLeftIconDrawn);
const ArrowsUpDownIcon = sprite("arrows-up-down", ArrowsUpDownIconDrawn);
const ArrowUpOnSquareIcon = sprite("arrow-up-on-square", ArrowUpOnSquareIconDrawn);
const ArrowUpRightIcon = sprite("arrow-up-right", ArrowUpRightIconDrawn);
const BackwardIcon = sprite("backward", BackwardIconDrawn);
const Bars2Icon = sprite("bars-2", Bars2IconDrawn);
const Bars3Icon = sprite("bars-3", Bars3IconDrawn);
const BellIcon = sprite("bell", BellIconDrawn);
const BoltIcon = sprite("bolt", BoltIconDrawn);
const LightBulbIcon = sprite("light-bulb", LightBulbIconDrawn);
const BookmarkIcon = sprite("bookmark", BookmarkIconDrawn);
const BookOpenIcon = sprite("book-open", BookOpenIconDrawn);
const BuildingLibraryIcon = sprite("building-library", BuildingLibraryIconDrawn);
const ChartPieIcon = sprite("chart-pie", ChartPieIconDrawn);
const ChatBubbleBottomCenterTextIcon = sprite(
  "chat-bubble-bottom-center-text",
  ChatBubbleBottomCenterTextIconDrawn,
);
const CheckIcon = sprite("check", CheckIconDrawn);
const ChevronDownIcon = sprite("chevron-down", ChevronDownIconDrawn);
const ChevronLeftIcon = sprite("chevron-left", ChevronLeftIconDrawn);
const ChevronRightIcon = sprite("chevron-right", ChevronRightIconDrawn);
const ChevronUpDownIcon = sprite("chevron-up-down", ChevronUpDownIconDrawn);
const ClockIcon = sprite("clock", ClockIconDrawn);
const Cog6ToothIcon = sprite("cog-6-tooth", Cog6ToothIconDrawn);
const DocumentDuplicateIcon = sprite("document-duplicate", DocumentDuplicateIconDrawn);
const DocumentTextIcon = sprite("document-text", DocumentTextIconDrawn);
const EllipsisHorizontalIcon = sprite("ellipsis-horizontal", EllipsisHorizontalIconDrawn);
const EllipsisVerticalIcon = sprite("ellipsis-vertical", EllipsisVerticalIconDrawn);
const ExclamationCircleIcon = sprite("exclamation-circle", ExclamationCircleIconDrawn);
const EyeIcon = sprite("eye", EyeIconDrawn);
const ForwardIcon = sprite("forward", ForwardIconDrawn);
const GiftIcon = sprite("gift", GiftIconDrawn);
const GlobeAltIcon = sprite("globe-alt", GlobeAltIconDrawn);
const EnvelopeIcon = sprite("envelope", EnvelopeIconDrawn);
const PhoneIcon = sprite("phone", PhoneIconDrawn);
const HeartIcon = sprite("heart", HeartIconDrawn);
const InformationCircleIcon = sprite("information-circle", InformationCircleIconDrawn);
const KeyIcon = sprite("key", KeyIconDrawn);
const LanguageIcon = sprite("language", LanguageIconDrawn);
const ListBulletIcon = sprite("list-bullet", ListBulletIconDrawn);
const MagnifyingGlassIcon = sprite("magnifying-glass", MagnifyingGlassIconDrawn);
const MapPinIcon = sprite("map-pin", MapPinIconDrawn);
const CalendarIcon = sprite("calendar", CalendarIconDrawn);
const MinusIcon = sprite("minus", MinusIconDrawn);
const MoonIcon = sprite("moon", MoonIconDrawn);
const MusicalNoteIcon = sprite("musical-note", MusicalNoteIconDrawn);
const PauseIcon = sprite("pause", PauseIconDrawn);
const PencilIcon = sprite("pencil", PencilIconDrawn);
const PencilSquareIcon = sprite("pencil-square", PencilSquareIconDrawn);
const PhotoIcon = sprite("photo", PhotoIconDrawn);
const PlayCircleIcon = sprite("play-circle", PlayCircleIconDrawn);
const PlayIcon = sprite("play", PlayIconDrawn);
const PlusIcon = sprite("plus", PlusIconDrawn);
const PlusCircleIcon = sprite("plus-circle", PlusCircleIconDrawn);
const QuestionMarkCircleIcon = sprite("question-mark-circle", QuestionMarkCircleIconDrawn);
const QueueListIcon = sprite("queue-list", QueueListIconDrawn);
const SparklesIcon = sprite("sparkles", SparklesIconDrawn);
const SpeakerWaveIcon = sprite("speaker-wave", SpeakerWaveIconDrawn);
const SpeakerXMarkIcon = sprite("speaker-x-mark", SpeakerXMarkIconDrawn);
const Square2StackIcon = sprite("square-2-stack", Square2StackIconDrawn);
const Squares2X2Icon = sprite("squares-2-x-2", Squares2X2IconDrawn);
const StopIcon = sprite("stop", StopIconDrawn);
const SunIcon = sprite("sun", SunIconDrawn);
const TableCellsIcon = sprite("table-cells", TableCellsIconDrawn);
const TrashIcon = sprite("trash", TrashIconDrawn);
const UserIcon = sprite("user", UserIconDrawn);
const UsersIcon = sprite("users", UsersIconDrawn);
const ArchiveBoxIcon = sprite("archive-box", ArchiveBoxIconDrawn);
const VideoCameraIcon = sprite("video-camera", VideoCameraIconDrawn);
const XMarkIcon = sprite("x-mark", XMarkIconDrawn);
const BookmarkFilledIcon = sprite("bookmark-filled", BookmarkFilledIconDrawn);
const CheckFilledIcon = sprite("check-filled", CheckFilledIconDrawn);
const HeartFilledIcon = sprite("heart-filled", HeartFilledIconDrawn);
const StarIcon = sprite("star", StarIconDrawn);
const StarFilledIcon = sprite("star-filled", StarFilledIconDrawn);

/**
 * The pin drawn whole, for a picture rendered off the page (the email's pin), where no sprite is
 * set and a reference to one draws nothing.
 */
export const LocationDrawing = MapPinIconDrawn;

/**
 * The glyphs' drawings, each once, for every glyph on the page to refer to. The root layout sets
 * it at the top of the body; a page without it draws no glyphs.
 */
export function GlyphSprite() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute overflow-hidden">
      {DRAWINGS.map(([id, Drawn]) => (
        <symbol key={id} id={`glyph-${id}`} viewBox="0 0 24 24">
          <Drawn width={24} height={24} />
        </symbol>
      ))}
    </svg>
  );
}

export function SearchGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <MagnifyingGlassIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A clock: what has happened to a record, its changes in order. */
export function HistoryGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ClockIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A box: what is kept from the archives. */
export function ArchiveGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ArchiveBoxIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** An x: ends a flow, clears a field, dismisses a chip. */
export function CloseGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <XMarkIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

export function ChevronGlyph({
  direction = "right",
  color,
  className,
  ...props
}: GlyphProps & { direction?: "right" | "down" | "back" }) {
  const Icon =
    direction === "down"
      ? ChevronDownIcon
      : direction === "back"
        ? ChevronLeftIcon
        : ChevronRightIcon;
  // Back points against the reading direction, so it turns over in a right-to-left page.
  return (
    <Icon
      className={colorClass(color, cn(direction === "back" && "rtl:-scale-x-100", className))}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A wrapped box: what is inside is a surprise, as a verse picked at random is. */
export function GiftGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <GiftIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/**
 * A symbol that turns into another as a state changes (the menu and its x, the sun and the moon):
 * both stand in one place, and the one that leaves turns and shrinks as the other comes.
 */
export function SwapGlyph({
  swapped,
  from,
  to,
}: {
  swapped: boolean;
  from: ReactNode;
  to: ReactNode;
}) {
  const layer = (shown: boolean, away: string) =>
    cn(
      "col-start-1 row-start-1 transition-[opacity,rotate,scale] duration-settle ease-settle motion-reduce:transition-none",
      shown ? "opacity-100" : cn("scale-50 opacity-0", away),
    );
  return (
    <span aria-hidden className="grid place-items-center">
      <span className={layer(!swapped, "rotate-90")}>{from}</span>
      <span className={layer(swapped, "-rotate-90")}>{to}</span>
    </span>
  );
}

/** The menu, and the x that closes it: one turns into the other. */
export function MenuGlyph({ open = false, ...props }: GlyphProps & { open?: boolean }) {
  const drawn = ({ color, className, ...rest }: GlyphProps) => ({
    className: colorClass(color, className),
    width: SIZE,
    height: SIZE,
    ...rest,
  });
  return (
    <SwapGlyph
      swapped={open}
      from={<Bars3Icon {...drawn(props)} />}
      to={<XMarkIcon {...drawn(props)} />}
    />
  );
}

/**
 * Three dots: more of the same kind, in a menu (where a work also lives, a row's other actions).
 * Stood upright at the end of a row of glyphs, so it reads as the row's overflow and not one more
 * action beside the others.
 */
export function EllipsisGlyph({
  vertical = false,
  color,
  className,
  ...props
}: GlyphProps & { vertical?: boolean }) {
  const Icon = vertical ? EllipsisVerticalIcon : EllipsisHorizontalIcon;
  return <Icon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

/** A box with an arrow leaving it: share this, or copy its link. */
export function ShareGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ArrowUpOnSquareIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** An arrow leaving a door: ends the session on this device. */
export function SignOutGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ArrowRightEndOnRectangleIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A tray with an arrow into it: a file kept to this device. */
export function DownloadGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ArrowDownTrayIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** Sparkles: an answer written by a model, never the text itself. */
export function SparkleGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <SparklesIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A framed picture: artwork and the tools that make it. */
export function PhotoGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <PhotoIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A bolt: the quicker of two ways to answer. */
export function BoltGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <BoltIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A bulb: the deeper of two ways to answer, which reads more before it answers. */
export function DeeperGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <LightBulbIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A share of a pie: how much of an allowance is used, the day's usage. */
export function UsageGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ChartPieIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A chevron up over a chevron down: a pop-up button that opens a choice. */
export function UpDownGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ChevronUpDownIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A pencil: change this one value, in a dialog of its own. */
export function EditGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <PencilIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A pencil over a page: begin something new to write, a new chat (`square.and.pencil` in the app). */
export function ComposeGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <PencilSquareIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A bin: remove this for good (`trash` in the app). */
export function TrashGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <TrashIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** An eye: what one may see and do on a page, its access. */
export function EyeGlyph({ color, className, ...props }: GlyphProps) {
  return <EyeIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

/** A key: a passkey, the way in that a device holds. */
export function KeyGlyph({ color, className, ...props }: GlyphProps) {
  return <KeyIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

/** A columned hall: the organization and its board, and the Library's part of a topic. */
export function OrganizationGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <BuildingLibraryIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** Two heads and shoulders: the members, everyone with an account. */
export function PeopleGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <UsersIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** Two bars: a grip, by which a row is dragged into its place. */
export function GripGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <Bars2Icon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A head and shoulders: the account. */
export function PersonGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <UserIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A check; `filled`, a check in a filled circle, for a choice made. */
export function CheckGlyph({
  filled = false,
  color,
  className,
  ...props
}: GlyphProps & { filled?: boolean }) {
  const Icon = filled ? CheckFilledIcon : CheckIcon;
  return <Icon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

export function SunGlyph({ color, className, ...props }: GlyphProps) {
  return <SunIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

export function MoonGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <MoonIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A gear: the reader's settings. */
export function GearGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <Cog6ToothIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** Sliders: a setting's own controls, opened beside its switch (Adjust). */
export function SlidersGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <AdjustmentsHorizontalIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A bell: notifications, sent to a phone or a browser. */
export function BellGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <BellIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** An open book: the suras, reading. */
export function BookGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <BookOpenIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A ribbon: a verse, a sura, an appendix or a work kept to come back to, filled once it is. */
export function BookmarkGlyph({
  filled = false,
  color,
  className,
  ...props
}: GlyphProps & { filled?: boolean }) {
  const Icon = filled ? BookmarkFilledIcon : BookmarkIcon;
  return <Icon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

/** Two arrows: the order of a list. */
export function SortGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ArrowsUpDownIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A mark in a circle: something did not go as asked, beside the words that say why. */
export function AlertGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ExclamationCircleIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** Two arrows chasing round: read it again now. */
/** A list of lines: the reader's Verses mode, each verse its own card. */
export function ListGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ListBulletIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

export function RefreshGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ArrowPathIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A pin: where something is, a city a time is for. */
export function LocationGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <MapPinIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A calendar: when something happens, a gathering's day and times. */
export function CalendarGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <CalendarIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A globe: the languages. */
export function GlobeGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <GlobeAltIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A handset: a way to call. */
export function PhoneGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <PhoneIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** An envelope: a way to write. */
export function MailGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <EnvelopeIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

export function PlusGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <PlusIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A plus in a circle: give a value where there is none yet, as an edit glyph changes one. */
export function AddGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <PlusCircleIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

export function MinusGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <MinusIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A page of text: an appendix. */
export function DocumentGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <DocumentTextIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/**
 * A person: who recites, the voice a recitation is heard in, as the app marks the reciter with a
 * person speaking. A microphone read as recording, not as a voice to choose.
 */
export function ReciterGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <UserIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A play button in a circle: a recording, heard or watched elsewhere. */
export function RecordingGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <PlayCircleIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** Onward: what a control leads to, after its word ("Ask AI"), or down to it on the same page. */
export function ArrowGlyph({
  direction = "right",
  color,
  className,
  ...props
}: GlyphProps & { direction?: "right" | "down" }) {
  const Icon = direction === "down" ? ArrowDownIcon : ArrowRightIcon;
  return <Icon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

/** An arrow leaving: a link off this page. */
export function ArrowOutGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ArrowUpRightIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** Ends what is on its way: an answer being written. */
export function StopGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <StopIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** Arrows out to the corners, or in from them: a view takes the whole screen, or gives it back. */
export function ExpandGlyph({
  collapse = false,
  color,
  className,
  ...props
}: GlyphProps & { collapse?: boolean }) {
  const Icon = collapse ? ArrowsPointingInIcon : ArrowsPointingOutIcon;
  return <Icon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

/** Two squares, one behind the other: pages kept aside, to go back to. */
/** Four squares: the whole set behind a row, as the app's Browse reads. */
export function GridGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <Squares2X2Icon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

export function TabsGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <Square2StackIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** Two sheets, one over the other: copy the text. */
export function CopyGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <DocumentDuplicateIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A circled i: what there is to know about a thing, opened in a sheet of its own. */
export function InfoGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <InformationCircleIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

export function HelpGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <QuestionMarkCircleIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A character beside a letter of another script: a language, and the work of translating into it. */
export function LanguageGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <LanguageIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A note: music, the tracks the community shares. */
export function MusicGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <MusicalNoteIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A film camera: footage. */
export function VideoGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <VideoCameraIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A grid of cells: records as a table, the data behind the pages. */
export function TableGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <TableCellsIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A triangle pointing on: play what is recited. */
export function PlayGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <PlayIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** Two bars: hold what is playing where it is. */
export function PauseGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <PauseIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/*
 * The player's glyphs: a track's controls and the places beside it, as Apple Music draws them.
 */

/** A heart: a track kept as a favorite, filled once it is. */
export function HeartGlyph({
  filled = false,
  color,
  className,
  ...props
}: GlyphProps & { filled?: boolean }) {
  const Icon = filled ? HeartFilledIcon : HeartIcon;
  return <Icon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

/** A star: a thing the team puts first, filled once it is. */
export function StarGlyph({
  filled = false,
  color,
  className,
  ...props
}: GlyphProps & { filled?: boolean }) {
  const Icon = filled ? StarFilledIcon : StarIcon;
  return <Icon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />;
}

/** Two arrows crossing: play in an order of chance. */
export function ShuffleGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ArrowsRightLeftIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A loop: play the list again from its start, or the one track again. */
export function RepeatGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ArrowPathRoundedSquareIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** Lines in a list: what plays next. */
export function QueueGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <QueueListIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** Words in a bubble: a track's lyrics. */
export function LyricsGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ChatBubbleBottomCenterTextIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** Two arrows back: the track before. */
export function BackwardGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <BackwardIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** Two arrows on: the track after. */
export function ForwardGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <ForwardIcon className={colorClass(color, className)} width={SIZE} height={SIZE} {...props} />
  );
}

/** A speaker with its waves: the sound, as loud as it is set. */
export function VolumeGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <SpeakerWaveIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}

/** A speaker crossed out: no sound. */
export function MuteGlyph({ color, className, ...props }: GlyphProps) {
  return (
    <SpeakerXMarkIcon
      className={colorClass(color, className)}
      width={SIZE}
      height={SIZE}
      {...props}
    />
  );
}
