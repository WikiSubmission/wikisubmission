"use client";

import { qiblaFor } from "@ws/practices";
import { site } from "@ws/site";
import {
  Button,
  ButtonLink,
  ChevronGlyph,
  EmptyState,
  HStack,
  Text,
  TextButton,
  VStack,
} from "@ws/ui";
import { type ReactNode, useState } from "react";
import { CityDialog } from "../../components/practices/city-dialog";
import { SignInNote } from "../../components/sign-in-note";
import { QIBLA } from "../../content/practices";
import type { ReaderCity } from "../../lib/practices";
import type { PrayerNotify } from "../../lib/practices/notify";
import { useCity } from "../../lib/practices/use-city";
import { useQiblaMethod } from "../../lib/practices/use-compass";
import { useFollow } from "../../lib/practices/use-follow";
import { useNow } from "../../lib/practices/use-now";
import { AnyPlace, type Lookup } from "./any-place";
import { CityCard } from "./city-card";
import { FastingMonthView } from "./fasting-month";
import { MidpointCard, MidpointLine, MidpointSheet } from "./midpoint";
import { NotificationsCard } from "./notifications-card";
import { Module, PrayerTimes } from "./prayer-times";
import { QiblaSheet } from "./qibla";

/**
 * One frame for both practices, since one city serves them, with no tabs between them, as in the
 * app: the prayer times, then their cards in the app's order (Prayer direction, opening its
 * compass in a sheet; Notifications, signed in; Fasting, opening the month; the city's card with
 * Change; a Submitter's community; the afternoon at the midpoint; and last Any place, which looks
 * up anywhere in a sheet); the month, with the way back to the prayer times above it and under its
 * days which city they are for with Update. A city that follows the location is looked at again
 * as the page opens (`useFollow`). Without a city, the cutout that asks for one. Signed out, a
 * line at the foot says where the city is kept and what an account adds.
 */
export function Practices({
  path,
  initial,
  signedIn,
  lookup = null,
  notify = null,
  manage = "",
  community = null,
  guide = null,
}: {
  /** The open view's address, from the site map. */
  path: string;
  initial: ReaderCity | null;
  signedIn: boolean;
  /** A place looked up from the prayer times' address (`?q=`), which opens Any place on it. */
  lookup?: Lookup | null;
  /** The prayers' notifications as the account keeps them; null signed out. */
  notify?: PrayerNotify | null;
  /** The dashboard's notifications, where the rest of them are chosen. */
  manage?: string;
  /** A Submitter's community card (`CommunityCard`), drawn on the server; null for anyone else. */
  community?: ReactNode;
  /** How to pray (`PrayerGuide`), on the prayer times under their cards, with a city or without. */
  guide?: ReactNode;
}) {
  const { city, ready, choose, remove, setMidpoint } = useCity({ initial, signedIn });
  const following = useFollow({ city, choose });
  const [chosenQibla, chooseQibla] = useQiblaMethod();
  const [facing, setFacing] = useState(false);
  const [open, setOpen] = useState(false);
  // The afternoon at the midpoint's sheet, from its card or the line under the city, with the
  // method as it opened on it: the choice is kept at once, and read live the sheet's action would
  // turn to the other choice's as it closed.
  const [explaining, setExplaining] = useState({ open: false, on: false });
  const explain = () => setExplaining({ open: true, on: city?.midpoint === true });
  const now = useNow();
  // Which city the month is for, a footnote under it, with the way to change it; close under it,
  // while the afternoon is at the midpoint, a line saying so. The prayer times keep the line alone,
  // since their city has its own card.
  const placeLine = (c: ReaderCity) => (
    <>
      <Text font="caption">
        <Text as="strong" font="caption" color="primary" className="font-semibold">
          {c.label}.
        </Text>{" "}
        <TextButton font="caption" aria-label="Update city" onClick={() => setOpen(true)}>
          Update
        </TextButton>
      </Text>
      {c.midpoint ? <MidpointLine onOpen={explain} /> : null}
    </>
  );
  return (
    <VStack spacing="lg">
      {path.endsWith("/fasting") ? (
        <HStack>
          <ButtonLink size="small" href={`${site.practices}/prayer-times`}>
            <ChevronGlyph direction="back" aria-hidden />
            Prayer times
          </ButtonLink>
        </HStack>
      ) : null}
      {!ready || !now ? null : !city ? (
        <>
          <EmptyState
            action={
              <Button variant="primary" onClick={() => setOpen(true)}>
                Choose a city
              </Button>
            }
          >
            No city yet.
          </EmptyState>
          {/* A shared look-up opens for a reader with no city of their own as well. */}
          {lookup && path.endsWith("/prayer-times") ? (
            <AnyPlace
              card={false}
              lookup={lookup}
              city={null}
              qibla={chosenQibla}
              choose={choose}
            />
          ) : null}
        </>
      ) : path.endsWith("/prayer-times") ? (
        <PrayerTimes
          city={city}
          now={now}
          place={city.midpoint ? <MidpointLine onOpen={explain} /> : null}
          before={
            <>
              <Module name={QIBLA.title} onClick={() => setFacing(true)}>
                {QIBLA.short(qiblaFor(city, chosenQibla))}
              </Module>
              {notify ? <NotificationsCard notify={notify} manage={manage} /> : null}
            </>
          }
          cards={
            <>
              <CityCard
                city={city}
                onChange={() => setOpen(true)}
                followedAt={following.at}
                onLocate={() => void following.use()}
                locating={following.locating}
                why={following.why}
              />
              {community}
              <MidpointCard on={city.midpoint === true} onOpen={explain} />
              <AnyPlace lookup={lookup} city={city} qibla={chosenQibla} choose={choose} />
            </>
          }
        />
      ) : (
        <FastingMonthView city={city} now={now} place={placeLine(city)} />
      )}
      {guide && path.endsWith("/prayer-times") ? guide : null}
      {ready && !signedIn ? (
        // Centered on the cards' column, not the page, so it reads as theirs.
        <VStack width="sheet">
          <SignInNote
            title="Keep your city on every device"
            detail={city ? undefined : null}
            // A shared look-up comes back with its place, open as it was left.
            next={lookup ? `${path}?q=${encodeURIComponent(lookup.q)}` : path}
          />
        </VStack>
      ) : null}
      <MidpointSheet
        open={explaining.open}
        onClose={() => setExplaining((e) => ({ ...e, open: false }))}
        on={explaining.on}
        onChange={setMidpoint}
      />
      {city ? (
        <QiblaSheet
          open={facing}
          onClose={() => setFacing(false)}
          city={city}
          chosen={chosenQibla}
          onChoose={chooseQibla}
        />
      ) : null}
      <CityDialog
        open={open}
        onClose={() => setOpen(false)}
        city={city}
        signedIn={signedIn}
        onChoose={choose}
        onRemove={remove}
      />
    </VStack>
  );
}
