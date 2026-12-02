import { Fragment, type ReactNode } from "react";
import { TextLink } from "./button.tsx";
import { cn } from "./cn.ts";
import { type MarkdownSpan, markdownBlocks } from "./markdown.ts";
import { type Color, type Font, Text } from "./text.tsx";

/** An address off the site opens beside it; the site's own pages and an email open in place. */
const away = (href: string) =>
  href.startsWith("https://") ? { target: "_blank", rel: "noreferrer" } : {};

function spans(list: MarkdownSpan[]): ReactNode[] {
  return list.map((s): ReactNode => {
    if (s.kind === "text") return <Fragment key={s.at}>{s.text}</Fragment>;
    if (s.kind === "break") return <br key={s.at} />;
    if (s.kind === "strong")
      return (
        // In the first ink, so it stands out of the second ink a notice's words take, as the app's
        // notices set it.
        <strong key={s.at} className="font-semibold text-ink-1">
          {spans(s.children)}
        </strong>
      );
    if (s.kind === "em") return <em key={s.at}>{spans(s.children)}</em>;
    return (
      <TextLink key={s.at} href={s.href} {...away(s.href)}>
        {spans(s.children)}
      </TextLink>
    );
  });
}

export interface MarkdownTextProps {
  /** A little Markdown: links, bold, italic, line breaks, paragraphs and lists (`markdown.ts`). */
  text: string;
  font?: Font;
  color?: Color | undefined;
  /** One line of words, every block run together: a strip's message. */
  inline?: boolean;
  className?: string;
}

/**
 * Copy written as a little Markdown, as an admin writes a notice: each paragraph a Text in the
 * font, lists as the system sets them, links as links. Never HTML.
 */
export function MarkdownText({ text, font = "body", color, inline, className }: MarkdownTextProps) {
  const blocks = markdownBlocks(text);
  const tone = color ? { color } : {};
  if (inline)
    return (
      <Text as="span" font={font} {...tone} className={cn(className)}>
        {blocks.map((b) => (
          <Fragment key={b.at}>
            {b.at > 0 ? " " : null}
            {b.kind === "paragraph"
              ? spans(b.spans)
              : b.items.map((item) => (
                  <Fragment key={item.at}>
                    {item.at > 0 ? ", " : null}
                    {spans(item.spans)}
                  </Fragment>
                ))}
          </Fragment>
        ))}
      </Text>
    );
  return (
    <div className={cn("flex flex-col gap-xs", className)}>
      {blocks.map((b) =>
        b.kind === "paragraph" ? (
          <Text key={b.at} font={font} {...tone}>
            {spans(b.spans)}
          </Text>
        ) : (
          <Text key={b.at} as="ul" font={font} {...tone} className="list-disc ps-md">
            {b.items.map((item) => (
              <li key={item.at}>{spans(item.spans)}</li>
            ))}
          </Text>
        ),
      )}
    </div>
  );
}
