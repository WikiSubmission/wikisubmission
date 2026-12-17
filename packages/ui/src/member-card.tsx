import type { ComponentProps, ElementType, ReactNode } from "react";
import { Avatar } from "./avatar.tsx";
import { cn, focusRing } from "./cn.ts";
import { Geometry } from "./geometry.tsx";
import { ChevronGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";
import { Pill } from "./surfaces.tsx";

export type MemberCardProps<T extends ElementType = "a"> = {
  name: string;
  /** Their picture, the one they chose or the provider's; their first letter shows without it. */
  avatar?: string | null | undefined;
  email?: string | null | undefined;
  /** The account's role, as a label: "Admin". */
  roleLabel: string;
  /** When the account began, already formatted: "Since Sep 26, 2026". */
  since?: ReactNode;
  /** Picks the band's tone and pattern; the account's id, so a person's card is always the same. */
  seed: string;
  /** A picture for the band in place of the pattern: their community's, where it has one. */
  backdrop?: string | null | undefined;
  /** The card opens the account: the whole card is the link, a chevron at its trailing edge. */
  href?: string | undefined;
  /** The link element, where it is not the provider's router link. */
  as?: T;
  /**
   * A control over the picture's corner, the pencil that changes it: with `href`, the card's link
   * then lies under the card rather than around it, so the control is a button of its own.
   */
  avatarAction?: ReactNode;
  /** Optional profile details below the role and join date. */
  details?: ReactNode;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "className" | "children" | "href">;

/**
 * A person as a pass, the way one sits in Wallet: a band across the top in a tile tone with its
 * star drawn across it, and beneath it, on the card surface, the picture stepping down over the
 * band's edge, the name in the heading with the email in the second ink, and at the foot the
 * role as a quiet Pill beside how long they have held an account. A `backdrop` is their community's picture across the band
 * in place of the star, with nothing written over it. The words are the ink tiers,
 * so the card reads on every page; only the band carries color. With `href` the whole card opens
 * the account, a chevron says so, and hover brightens the star; nothing moves. `avatarAction`
 * stands over the picture's corner, the pencil that changes it.
 */
export function MemberCard<T extends ElementType = "a">({
  name,
  avatar,
  email,
  roleLabel,
  since,
  seed,
  backdrop,
  href,
  as,
  avatarAction,
  details,
  className,
  ...rest
}: MemberCardProps<T>) {
  const Link = (as ?? LinkElement) as ElementType;
  // With a control of its own on the card, the link is laid under it rather than wrapped around it.
  const stretched = Boolean(href && avatarAction);
  const Tag = (href && !stretched ? Link : "div") as ElementType;
  return (
    <Tag
      {...(href && !stretched ? { href } : {})}
      className={cn(
        "group card-surface relative flex flex-col overflow-hidden rounded-card",
        href && "swell",
        href && !stretched && focusRing,
        className,
      )}
      {...(stretched ? {} : rest)}
    >
      {stretched ? (
        <Link href={href} className={cn("absolute inset-0 rounded-card", focusRing)} {...rest} />
      ) : null}
      <div className="relative isolate h-figure-card shrink-0">
        <Geometry seed={seed} kind="star" intensity="fill" backdrop={backdrop ?? undefined} />
      </div>
      <div className="flex flex-col gap-md p-md">
        <div className="flex items-end justify-between gap-sm">
          <div className="relative -mt-xl shrink-0">
            <Avatar name={name} src={avatar ?? null} size="large" />
            {avatarAction ? (
              <div className="absolute -end-xs -bottom-xs z-raised">{avatarAction}</div>
            ) : null}
          </div>
          {href ? <ChevronGlyph className="size-icon-md shrink-0 text-ink-3" aria-hidden /> : null}
        </div>
        <div className="flex min-w-0 flex-col">
          <span className={cn("text-heading text-ink-1", details ? "break-words" : "truncate")}>
            {name}
          </span>
          {email ? (
            <span className={cn("text-subhead text-ink-2", details ? "break-words" : "truncate")}>
              {email}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <Pill>{roleLabel}</Pill>
          {since ? <span className="text-caption text-ink-3">{since}</span> : null}
        </div>
        {details}
      </div>
    </Tag>
  );
}
