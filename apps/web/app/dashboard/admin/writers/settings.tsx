"use client";

import { Fact, Facts, Text } from "@ws/ui";
import { plural } from "../../../../lib/format";
import { EditableFact } from "../../_frame/editable-fact";
import { LiveSwitch } from "../../_frame/live-switch";
import { saveWriterSettings } from "./actions";
import { aheadOf, dollarsOf, LIMITS, usd, type WriterSettings } from "./writers";

/**
 * How a writer runs, each fact saved on its own with the others as they stand: on or off, how
 * many days ahead it keeps written, and what it may spend a day; then what it has spent today in
 * UTC against that cap, in the danger ink once it is reached, since the writer then waits for
 * tomorrow; last, the way to its prompts in SubmissionAI.
 */
export function WriterSettingsFacts({
  writer,
  title,
  settings,
  spentToday,
  prompts,
}: {
  writer: string;
  title: string;
  settings: WriterSettings;
  spentToday: number;
  /** Where its instructions are edited, and their names. */
  prompts: { href: string; names: string };
}) {
  const save = (next: Partial<WriterSettings>) =>
    saveWriterSettings(writer, { ...settings, ...next });
  const reached = settings.dailyDollars > 0 && spentToday >= settings.dailyDollars;
  return (
    <Facts label={`${title} settings`}>
      <Fact name="On" detail="When off, it writes only the days asked for.">
        <LiveSwitch
          label={`${title} writer on`}
          value={settings.enabled}
          editable
          save={(enabled) => save({ enabled })}
        />
      </Fact>
      <Fact name="Days ahead">
        <EditableFact
          label="Days ahead"
          value={String(settings.ahead)}
          shown={plural(settings.ahead, "day", "days")}
          editable
          field={{ kind: "text", maxLength: 2 }}
          save={async (typed) => {
            const ahead = aheadOf(typed);
            return ahead === null
              ? `Enter a whole number from 0 to ${LIMITS.ahead}.`
              : save({ ahead });
          }}
        />
      </Fact>
      <Fact name="Daily cap">
        <EditableFact
          label="Daily cap"
          value={settings.dailyDollars.toFixed(2)}
          shown={usd(settings.dailyDollars)}
          editable
          field={{ kind: "text", maxLength: 7 }}
          save={async (typed) => {
            const dailyDollars = dollarsOf(typed);
            return dailyDollars === null
              ? `Enter an amount from $0 to $${LIMITS.dailyDollars}.`
              : save({ dailyDollars });
          }}
        />
      </Fact>
      <Fact name="Spent today">
        <Text as="span" font="subhead" color={reached ? "danger" : "primary"}>
          {`${usd(spentToday)} of ${usd(settings.dailyDollars)}`}
        </Text>
      </Fact>
      <Fact name="Prompts" href={prompts.href}>
        {prompts.names}
      </Fact>
    </Facts>
  );
}
