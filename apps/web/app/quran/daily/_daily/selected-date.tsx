"use client";

import { Text } from "@ws/ui";
import { usePathname } from "next/navigation";
import { isDay } from "../../../../lib/daily/days";
import { dayLabel } from "../../../../lib/practices";
import { useToday } from "./use-today";

/**
 * The day chosen, beneath the page's title: the day the address names, else the reader's today,
 * known only once the page is in the browser, moving on with it at midnight.
 */
export function SelectedDate() {
  const path = usePathname();
  const today = useToday();
  const named = path.split("/").at(-1) ?? "";
  const day = isDay(named) ? named : today;
  return <Text font="lead">{day ? dayLabel(day) : ""}</Text>;
}
