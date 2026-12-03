import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getTopic, readTopic } from "../../../../lib/quran/topics";

/**
 * Turns away an address that names no topic before the page's loading state begins, so the
 * response can still be a 404. The directory, kept a day, answers for nearly every topic at once;
 * only a slug it lacks (a topic made since) waits on the topic's own read, which the page then
 * takes from the request's cache.
 */
export default async function TopicLayout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}) {
  const { slug } = await params;
  const known = await getTopic(slug).catch(() => null);
  if (!known && !(await readTopic(slug))) notFound();
  return children;
}
