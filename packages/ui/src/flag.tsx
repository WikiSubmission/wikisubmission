import { cn } from "./cn.ts";

const SIZE = {
  /** As tall as a small icon, inside a line or at a tile's foot. */
  sm: "h-icon-sm",
  /** As tall as a large icon, at the head of a page. */
  lg: "h-icon-lg",
} as const;

export interface FlagProps {
  /** The country, as its two-letter ISO code. */
  country: string;
  /** The country's name, which the flag reads as for a screen reader. */
  name: string;
  size?: keyof typeof SIZE;
  className?: string;
}

/**
 * A country's flag from flagcdn, drawn at two densities, four by three. It is one image, never
 * an emoji, so it is the same flag on every platform. A code that is not two letters draws nothing.
 */
export function Flag({ country, name, size = "sm", className }: FlagProps) {
  if (!/^[A-Z]{2}$/i.test(country)) return null;
  const code = country.toLowerCase();
  return (
    <img
      src={`https://flagcdn.com/w40/${code}.png`}
      srcSet={`https://flagcdn.com/w80/${code}.png 2x`}
      alt={name}
      loading="lazy"
      decoding="async"
      className={cn("flag w-auto shrink-0 select-none", SIZE[size], className)}
    />
  );
}
