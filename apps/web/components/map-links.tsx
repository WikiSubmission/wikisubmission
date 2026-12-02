"use client";

import {
  ArrowOutGlyph,
  BrandGlyph,
  Button,
  ChevronGlyph,
  CopyGlyph,
  HStack,
  LocationGlyph,
  Menu,
  NavLink,
  Option,
  OptionList,
} from "@ws/ui";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { appleMapsUrl, googleMapsUrl, type Place } from "../lib/communities/maps";

/**
 * The ways to open a place in maps and to copy its address, as one button of glass, Address, the
 * place's glyph before it and the chevron after, opening one menu: Apple Maps and Google Maps,
 * each with its maker's mark and the arrow out, since each opens another site, then Copy address,
 * after which the button says Copied for a moment. `compact` is the small size, for a place on a
 * card. The maps are left out where the place has no coordinates, the copy where it has no
 * address. The public page and the dashboard's sheets both draw it; a sheet may add its own button
 * to the row after it (`after`).
 */
export function MapLinks({
  place,
  address = "",
  compact = false,
  after,
}: {
  place: Place;
  /** The whole address, to copy. */
  address?: string;
  compact?: boolean;
  /** A button of the sheet's own at the row's end, drawn even where there are no maps. */
  after?: ReactNode;
}) {
  const apple = appleMapsUrl(place);
  const google = googleMapsUrl(place);
  const maps = Boolean(apple && google);
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!maps && !address && !after) return null;
  const copy = () => {
    setOpen(false);
    void navigator.clipboard
      .writeText(address)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      // A browser that refuses the clipboard leaves the address on the page to select.
      .catch(() => {});
  };
  return (
    <HStack spacing="xs" wrap>
      {maps || address ? (
        <>
          <span ref={anchor} className="inline-flex">
            <Button
              variant="glass"
              size={compact ? "small" : "regular"}
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              <LocationGlyph aria-hidden />
              <span aria-live="polite">{copied ? "Copied" : "Address"}</span>
              <ChevronGlyph direction="down" aria-hidden />
            </Button>
          </span>
          <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} aria-label="Address">
            <OptionList>
              {apple && google ? (
                <MapOptions apple={apple} google={google} onClose={() => setOpen(false)} />
              ) : null}
              {address ? (
                <Option leading={<CopyGlyph aria-hidden />} title="Copy address" onClick={copy} />
              ) : null}
            </OptionList>
          </Menu>
        </>
      ) : null}
      {after}
    </HStack>
  );
}

/** Apple Maps and Google Maps, each with its maker's mark and the arrow out. */
function MapOptions({
  apple,
  google,
  onClose,
}: {
  apple: string;
  google: string;
  onClose: () => void;
}) {
  return (
    <>
      <Option
        as="a"
        href={apple}
        target="_blank"
        rel="noreferrer"
        leading={<BrandGlyph brand="apple" size="sm" aria-hidden />}
        title="Apple Maps"
        value={<ArrowOutGlyph aria-hidden />}
        onClick={onClose}
      />
      <Option
        as="a"
        href={google}
        target="_blank"
        rel="noreferrer"
        leading={<BrandGlyph brand="google" size="sm" aria-hidden />}
        title="Google Maps"
        value={<ArrowOutGlyph aria-hidden />}
        onClick={onClose}
      />
    </>
  );
}

/** The menu of the two maps alone, for the arrow after a place given only as its area. */
function MapsMenu({
  anchor,
  open,
  onClose,
  apple,
  google,
}: {
  anchor: RefObject<HTMLSpanElement | null>;
  open: boolean;
  onClose: () => void;
  apple: string;
  google: string;
}) {
  return (
    <Menu anchor={anchor} open={open} onClose={onClose} aria-label="Open in maps">
      <OptionList>
        <MapOptions apple={apple} google={google} onClose={onClose} />
      </OptionList>
    </Menu>
  );
}

/**
 * The maps for a place given only as its area, as the arrow out alone, inline after the area's
 * name: the same menu as Address, for a reader who wants to see where the area is, without a
 * button that would offer the area as the door. Nothing where the place has no coordinates.
 */
export function MapsArrow({ place }: { place: Place }) {
  const apple = appleMapsUrl(place);
  const google = googleMapsUrl(place);
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  if (!(apple && google)) return null;
  return (
    <>
      <span ref={anchor} className="inline-flex">
        <NavLink
          as="button"
          type="button"
          font="lead"
          aria-label="Open in maps"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <ArrowOutGlyph aria-hidden />
        </NavLink>
      </span>
      <MapsMenu
        anchor={anchor}
        open={open}
        onClose={() => setOpen(false)}
        apple={apple}
        google={google}
      />
    </>
  );
}
