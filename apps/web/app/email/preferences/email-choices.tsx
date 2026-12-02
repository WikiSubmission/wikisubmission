"use client";

import { EMAIL_STREAMS, emailOn } from "@ws/db/contract";
import { OptionList, OptionSwitch, Text } from "@ws/ui";
import { useState } from "react";
import { chooseEmail } from "./actions";

/**
 * Every kind of email as a switch, each set at once, as the member's notifications set them.
 * A switch that did not hold goes back and says so.
 */
export function EmailChoices({
  token,
  chosen,
}: {
  token: string;
  /** The member's own choices; a kind never chosen takes its default. */
  chosen: Record<string, boolean>;
}) {
  const [values, setValues] = useState(chosen);
  const [refused, setRefused] = useState(false);
  return (
    <>
      <OptionList>
        {EMAIL_STREAMS.map((s) => (
          <OptionSwitch
            key={s.key}
            title={s.title}
            subtitle={s.description}
            checked={emailOn(s.key, (k) => values[k])}
            onChange={(on) => {
              setValues((v) => ({ ...v, [s.key]: on }));
              void chooseEmail(token, s.key, on)
                .catch(() => false)
                .then((held) => {
                  setRefused(!held);
                  if (!held) setValues((v) => ({ ...v, [s.key]: !on }));
                });
            }}
          />
        ))}
      </OptionList>
      {refused ? (
        <Text role="alert" font="caption" color="danger">
          That change did not save. Try again.
        </Text>
      ) : null}
    </>
  );
}
