"use client";

import { Button, Card, HStack, LocationGlyph, Spacer, Text, TextButton, VStack } from "@ws/ui";
import { Failure } from "../../components/failure";
import { LOCATION } from "../../content/practices";
import { locatedPhrase, type ReaderCity } from "../../lib/practices";

/**
 * The kept city as the app's `CityCard` holds it, without the app's map, since the site has none:
 * headed "Your city" with the city beneath and Change at the trailing end. A footnote off the card
 * says where the city came from: from the location, when that was last taken; chosen by hand, the
 * way to use the live location instead, after which it follows the location (`useFollow`).
 */
export function CityCard({
  city,
  onChange,
  followedAt,
  onLocate,
  locating,
  why,
}: {
  city: ReaderCity;
  onChange: () => void;
  /** When the location last set the city; null while the city was chosen by hand. */
  followedAt: Date | null;
  onLocate: () => void;
  locating: boolean;
  /** Why the last look found nothing. */
  why: string | null;
}) {
  return (
    // The footnote is the card's caption, not a card of its own: close under the card, and a step
    // more room beneath it before the next card, as the app sets the city's footnote.
    <VStack spacing="xs" className="pb-sm">
      <Card>
        <HStack alignment="top" spacing="sm">
          <VStack spacing="xs" className="min-w-0">
            <Text
              as="h2"
              font="caption"
              className="inline-flex items-center gap-xs font-semibold uppercase"
            >
              <LocationGlyph aria-hidden />
              Your city
            </Text>
            <Text font="label" color="primary">
              {city.label}
            </Text>
          </VStack>
          <Spacer />
          <Button size="small" onClick={onChange}>
            Change
          </Button>
        </HStack>
      </Card>
      <Text font="caption" className="px-xs">
        {followedAt ? (
          LOCATION.from(locatedPhrase(followedAt))
        ) : (
          <>
            {LOCATION.manual}{" "}
            <TextButton font="caption" disabled={locating} onClick={onLocate}>
              {LOCATION.useLive}
            </TextButton>
            .
          </>
        )}
      </Text>
      {why ? <Failure why={why} /> : null}
    </VStack>
  );
}
