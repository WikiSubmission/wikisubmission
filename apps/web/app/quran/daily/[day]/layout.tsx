import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { isDay, latestDay } from "../../../../lib/daily/days";

/**
 * Turns away an address that is not a day, or a day in everyone's future, so the response is a
 * 404. Whether it is the reader's today or later the browser decides, sending them to the Daily reading's today.
 */
export default async function DailyDayLayout({
  params,
  children,
}: {
  params: Promise<{ day: string }>;
  children: ReactNode;
}) {
  const { day } = await params;
  if (!isDay(day) || day > latestDay()) notFound();
  return children;
}
