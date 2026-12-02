import type { SVGProps } from "react";
import {
  siAndroid,
  siApple,
  siApplepay,
  siBitcoin,
  siDiscord,
  siFacebook,
  siGithub,
  siGofundme,
  siGoogle,
  siInstagram,
  siMastercard,
  siPaypal,
  siReddit,
  siVisa,
  siWhatsapp,
  siX,
  siYoutube,
  siZelle,
} from "simple-icons";
import { cn } from "./cn.ts";
import { COLOR, type Color } from "./text.tsx";

/*
 * Third-party marks come from simple-icons, never redrawn here. They render in the current ink,
 * monochrome, so a brand color never competes with the accent. The size is a manifest icon size.
 */
const BRANDS = {
  github: siGithub,
  discord: siDiscord,
  youtube: siYoutube,
  x: siX,
  apple: siApple,
  android: siAndroid,
  google: siGoogle,
  whatsapp: siWhatsapp,
  facebook: siFacebook,
  reddit: siReddit,
  instagram: siInstagram,
  paypal: siPaypal,
  gofundme: siGofundme,
  zelle: siZelle,
  applepay: siApplepay,
  visa: siVisa,
  mastercard: siMastercard,
  bitcoin: siBitcoin,
} as const;

export type BrandId = keyof typeof BRANDS;

/** The icon sizes, and `text`: the size of the type it sits beside, for a mark inside a line. */
const SIZE = {
  text: "glyph-text",
  sm: "size-icon-sm",
  md: "size-icon-md",
  lg: "size-icon-lg",
} as const;

export type BrandGlyphProps = Omit<SVGProps<SVGSVGElement>, "children" | "color"> & {
  brand: BrandId;
  size?: keyof typeof SIZE;
  color?: Color;
};

/** A brand's mark in the current ink. Decorative on its own; the link around it carries the name. */
export function BrandGlyph({ brand, size = "md", color, className, ...props }: BrandGlyphProps) {
  const icon = BRANDS[brand];
  return (
    <svg
      className={cn(SIZE[size], color && COLOR[color], className)}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      {...props}
    >
      <path d={icon.path} />
    </svg>
  );
}
