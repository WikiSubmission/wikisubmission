import { site } from "@ws/site";
import { TextLink } from "@ws/ui";
import type { ReactNode } from "react";

const ADDRESS = site.contact;
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export const external = (href: string) =>
  href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {};

/**
 * The text as written, its links in their sentences: `[words](href)` becomes the inline link, and
 * the contact address links itself wherever it occurs.
 */
export function DocumentText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const [whole, words, href] = match;
    const at = match.index ?? 0;
    if (at > last) parts.push(<Plain key={last} text={text.slice(last, at)} />);
    parts.push(
      <TextLink key={at} href={href ?? "#"} {...external(href ?? "")}>
        {words}
      </TextLink>,
    );
    last = at + whole.length;
  }
  if (last < text.length) parts.push(<Plain key={last} text={text.slice(last)} />);
  return <>{parts}</>;
}

/** Plain text, with the contact address a link wherever it occurs. */
function Plain({ text }: { text: string }) {
  const at = text.indexOf(ADDRESS);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <TextLink href={`mailto:${ADDRESS}`}>{ADDRESS}</TextLink>
      <Plain text={text.slice(at + ADDRESS.length)} />
    </>
  );
}
