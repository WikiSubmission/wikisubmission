import { ButtonLink, TextLink } from "./button.tsx";
import { GlyphButton } from "./chip.tsx";
import { cn } from "./cn.ts";
import { CloseGlyph } from "./icons.tsx";
import { MarkdownText } from "./markdown-text.tsx";
import { Shell } from "./shell.tsx";
import { Text } from "./text.tsx";

export interface NoticeAction {
  label: string;
  href: string;
}

const away = (href: string) =>
  href.startsWith("https://") ? { target: "_blank", rel: "noreferrer" } : {};

/** The close glyph on a notice: the ink of what it sits on, a 32 round target. */
function Dismiss({ onDismiss, className }: { onDismiss: () => void; className?: string }) {
  return (
    <GlyphButton aria-label="Close notice" onClick={onDismiss} className={className}>
      <CloseGlyph aria-hidden />
    </GlyphButton>
  );
}

export interface NoticeStripProps {
  /** The notice's body, a little Markdown, set as one line. */
  body: string;
  action?: NoticeAction | null;
  /** Closes it for this reader; without it the strip stays. */
  onDismiss?: (() => void) | undefined;
  /** The notice's id, so a reader's closed strips are hidden before the page paints. */
  id: string;
}

/**
 * A notice of the highest priority, above the navbar on every page, as the system's own banner
 * reads: a thin strip on the band, the message centered in the first ink, a link to act on it in
 * the accent, and a quiet close glyph at the trailing end when it may be closed, matched by an
 * empty slot at the leading end so the message stays centered on the page. It scrolls away with
 * the page; the bar keeps the top.
 */
export function NoticeStrip({ body, action, onDismiss, id }: NoticeStripProps) {
  return (
    <aside aria-label="Notice" data-notice={id} className="panel-surface">
      <Shell className="flex min-h-hit-sm items-center gap-sm py-xs">
        {onDismiss ? <span className="size-hit-sm shrink-0" aria-hidden /> : null}
        <p className="flex min-w-0 flex-1 flex-wrap items-baseline justify-center gap-x-sm text-center">
          <MarkdownText text={body} font="subhead" color="primary" inline />
          {action ? (
            <TextLink href={action.href} font="subhead" {...away(action.href)}>
              {action.label}
            </TextLink>
          ) : null}
        </p>
        {onDismiss ? (
          <GlyphButton
            aria-label="Close notice"
            onClick={onDismiss}
            className="-me-xs text-ink-3 hover:text-ink-2"
          >
            <CloseGlyph className="size-icon-sm" aria-hidden />
          </GlyphButton>
        ) : null}
      </Shell>
    </aside>
  );
}

export interface NoticeCardProps {
  title: string;
  body: string;
  action?: NoticeAction | null;
  onDismiss?: (() => void) | undefined;
  /** How long it has shown, short ("2h ago"), at the title's trailing end. */
  when?: string | undefined;
  className?: string;
}

/**
 * A notice as a card: its title on one line with how long it has shown at the trailing end, as a
 * notification sets them (the title gives way, never the time), its body as written, and its call
 * to action as a small button. The close glyph, where it may be closed, follows the time.
 */
export function NoticeCard({ title, body, action, onDismiss, when, className }: NoticeCardProps) {
  return (
    <section
      aria-label={title}
      className={cn("card-surface flex flex-col gap-sm rounded-card p-md", className)}
    >
      <div className="flex items-center gap-sm">
        <Text as="h3" font="label" color="primary" className="min-w-0 flex-1 truncate">
          {title}
        </Text>
        {onDismiss ? <Dismiss onDismiss={onDismiss} className="-my-xs -me-xs" /> : null}
      </div>
      <MarkdownText text={body} />
      {action || when ? (
        <div className="flex items-center gap-sm">
          {action ? (
            <ButtonLink href={action.href} size="small" {...away(action.href)}>
              {action.label}
            </ButtonLink>
          ) : null}
          {when ? (
            <Text as="span" font="caption" className="ms-auto shrink-0" suppressHydrationWarning>
              {when}
            </Text>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
