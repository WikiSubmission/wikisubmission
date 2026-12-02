"use client";

import type { PracticePlace } from "@ws/db/contract";
import { FieldDialog, LocationGlyph, TextButton } from "@ws/ui";
import { useEffect, useState, useTransition } from "react";
import { CITY_SEARCH_FAILED, LOCATION } from "../../content/practices";
import { locateCity, suggestCities } from "../../lib/practices/actions";
import { follow, locateHere } from "../../lib/practices/locate";
import { SuggestField } from "../suggest-field";

/**
 * The city the practices are read for, chosen as any one value is: a dialog with a field that
 * suggests cities as they are typed, Use my location beneath it, Save, and, once there is a city,
 * Remove at the leading end of the foot, which asks first. The note says where the city is kept,
 * since it leaves the device: with the account, or in this browser alone. The location is the
 * city at once, as the app's is, and the city then follows it (`useFollow`); a city chosen by
 * name, or none, stops that.
 */
export function CityDialog({
  open,
  onClose,
  city,
  signedIn,
  onChoose,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  city: PracticePlace | null;
  signedIn: boolean;
  /** Keeps the city found; says why when it could not. */
  onChoose: (place: PracticePlace) => Promise<string | null>;
  onRemove: () => Promise<string | null>;
}) {
  const [value, setValue] = useState("");
  const [shown, setShown] = useState("");
  const [removing, setRemoving] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!open) return;
    setValue("");
    setShown("");
    setWhy(null);
  }, [open]);
  const save = () =>
    start(async () => {
      const found = await locateCity(value, shown).catch(() => ({ error: CITY_SEARCH_FAILED }));
      if ("error" in found) return setWhy(found.error);
      const failed = await onChoose(found.place);
      if (failed) return setWhy(failed);
      follow(null);
      onClose();
    });
  const locate = () =>
    start(async () => {
      setWhy(null);
      const found = await locateHere();
      if ("error" in found) return setWhy(found.error);
      const failed = await onChoose(found.place);
      if (failed) return setWhy(failed);
      follow(new Date());
      onClose();
    });
  const remove = () =>
    start(async () => {
      const failed = await onRemove();
      setWhy(failed);
      if (failed) return;
      follow(null);
      setRemoving(false);
    });
  return (
    <>
      <FieldDialog
        open={open}
        onClose={onClose}
        title="Your city"
        note={
          signedIn
            ? "Kept with your account, for you alone."
            : "Kept in this browser. Sign in to keep it on every device."
        }
        onSave={save}
        canSave={shown.trim().length >= 2}
        busy={pending}
        error={why}
        onRemove={
          city
            ? () => {
                onClose();
                setWhy(null);
                setRemoving(true);
              }
            : undefined
        }
      >
        <SuggestField
          label="City"
          value={value}
          shown={shown}
          placeholder={city?.label ?? "Tucson, Arizona"}
          disabled={pending}
          suggest={suggestCities}
          chips
          glyph={<LocationGlyph aria-hidden />}
          onChange={(next) => {
            setValue(next.value);
            setShown(next.shown);
          }}
        />
        <TextButton
          font="subhead"
          className="inline-flex items-center gap-xs self-start"
          disabled={pending}
          onClick={locate}
        >
          <LocationGlyph aria-hidden />
          {LOCATION.use}
        </TextButton>
      </FieldDialog>
      <FieldDialog
        open={removing}
        onClose={() => setRemoving(false)}
        title="Remove your city"
        note={
          signedIn
            ? `Your account forgets ${city?.label ?? "it"}, on every device.`
            : `This browser forgets ${city?.label ?? "it"}.`
        }
        onSave={remove}
        destructive
        busy={pending}
        error={why}
        saveLabel="Remove"
      />
    </>
  );
}
