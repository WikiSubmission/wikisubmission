import { libraryText, libraryWork } from "@ws/db";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../../lib/auth/server";
import { addressed } from "../../../../../../lib/dashboard/codes";
import { requireTool, toolMeta } from "../../../../_frame/access";
import { TextPage } from "../../text";

export const metadata = toolMeta("library-works");

export default async function LibraryTextPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  await requireTool("library-works");
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const id = await addressed("library_works", (await params).id);
  const db = await authClient();
  const [{ work }, text] = await Promise.all([libraryWork(db, id), libraryText(db, id, page)]);
  if (!work) notFound();
  return <TextPage work={work} parts={text.parts} page={text.page} pages={text.pages} />;
}
